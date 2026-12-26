import type {
	Api,
	AssistantMessage,
	AssistantMessageEventStream,
	Model,
	SimpleStreamOptions,
	TranscriptContext,
	Usage,
} from "@earendil-works/pi-ai";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai/compat";
import type { ExtensionAPI, ProviderModelConfig } from "@earendil-works/pi-coding-agent";
import { MODELS as DAI_MODELS } from "./models";
import { solveChallenge } from "./solver";
import { randomJourneyID, UA } from "./shared";

const API_BASE_URL = "https://duck.ai/duckchat/v1/";
const MAX_OUTPUT_TOKENS = 8192;
// const CONTEXT_WINDOW = 131072;
const MODEL_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
const TEXT_IMAGE: ["text", "image"] = ["text", "image"];
const TEXT: ["text"] = ["text"];
const JOURNEY_ID = randomJourneyID();

const MODELS: ProviderModelConfig[] = DAI_MODELS.map((x) => {
	const c: ProviderModelConfig = {
		id: x.model,
		type: "chat",
		// TODO: I don't know the context window or max tokens
		contextWindow: x.inputCharLimit,
		maxTokens: MAX_OUTPUT_TOKENS,
		cost: MODEL_COST,
		name: `${x.modelName} ${x.modelVariant}`,
		input: x.inputImageSupport?.isAvailable ? TEXT_IMAGE : TEXT,
		reasoning: (x.supportedReasoningEffort?.length ?? 0) >= 1,
		thinkingLevelMap: {
			off: x.supportedReasoningEffort?.includes("none") ? "none" : null,
			xhigh: null,
			minimal: null,
			medium: x.supportedReasoningEffort?.includes("medium") ? "medium" : null,
			high: null,
			max: null,
			low: x.supportedReasoningEffort?.includes("low") ? "low" : undefined,
		},
		inputLimits: {
			images: x.inputImageSupport
				? {
						maxPerMessage: x.inputImageSupport.inputMessageLimits.imageCount,
						maxPerRequest: x.inputImageSupport.conversationLimits.totalImageCount,
						resize: {
							maxHeight: x.inputImageSupport.maxDimension,
						},
					}
				: undefined,
		},
		rank: x.costRank,
	};
	return c;
});
const STACK = "Error\nat c (https://duck.ai/dist/duckai-dist/entry.duckai.js:2:2295287)\nat async https://duck.ai/dist/duckai-dist/entry.duckai.js:2:1897099";

async function finalizeVqd(solved: any, startedAt: number) {
	const client_hashes = await Promise.all(
		solved.client_hashes.map(async (value: string) => {
			const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
			return btoa(String.fromCharCode(...new Uint8Array(digest)));
		}),
	);
	return {
		...solved,
		client_hashes,
		meta: {
			...solved.meta,
			origin: "https://duck.ai",
			stack: STACK,
			duration: String(Date.now() - startedAt),
		},
	};
}
function requestHeaders(vqdHash: string): Record<string, string> {
	return {
		accept: "text/event-stream",
		"accept-language": "en-US,en;q=0.9",
		"content-type": "application/json",
		priority: "u=1, i",
		"user-agent": UA,
		"x-ddg-journey-id": JOURNEY_ID,
		"x-duckai-consent-purposes": "user-location,image-generation,web-search,url-fetch",
		"x-duckai-continuation": "resubmit-context",
		"x-duckai-response-id": crypto.randomUUID(),
		"x-duckai-tool-approval": "web-search",
		"x-fe-signals": btoa(JSON.stringify({ start: Date.now(), events: [], end: 0 })),
		"x-fe-version": "serp_20261225_041050_ET-a1500f315fa3700f22e5729088bfffbc0463c7c7",
		"x-vqd-hash-1": vqdHash,
		origin: "https://duck.ai",
		referer: "https://duck.ai/",
		"sec-ch-ua": '"Google Chrome";v="159", "Not/A)Brand";v="8", "Chromium";v="159"',
		"sec-ch-ua-mobile": "?0",
		"sec-ch-ua-platform": '"Windows"',
		"sec-fetch-dest": "empty",
		"sec-fetch-mode": "cors",
		"sec-fetch-site": "same-origin",
	};
}
function emptyUsage(): Usage {
	return {
		input: 0,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		totalTokens: 0,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
	};
}

function streamDuckAI(
	model: Model<Api>,
	context: TranscriptContext,
	options?: SimpleStreamOptions,
): AssistantMessageEventStream {
	const fetchImpl = options?.fetch ?? fetch;
	const stream = createAssistantMessageEventStream();

	(async () => {
		const partial: AssistantMessage = {
			role: "assistant",
			content: [],
			api: model.api,
			provider: model.provider,
			model: model.id,
			usage: emptyUsage(),
			stopReason: "pending",
			timestamp: Date.now(),
		};
		let textIndex = -1;
		let finished = false;

		const snapshot = (): AssistantMessage => ({
			...partial,
			content: partial.content.map((c) => ({ ...c })),
			usage: { ...partial.usage, cost: { ...partial.usage.cost } },
		});

		const finish = (stopReason: "stop" | "error" | "aborted", errorMessage?: string) => {
			if (finished) return;
			finished = true;

			if (textIndex !== -1) {
				const block = partial.content[textIndex];
				if (block?.type === "text") {
					stream.push({
						type: "text_end",
						contentIndex: textIndex,
						content: block.text,
						partial: snapshot(),
					});
				}
			}

			partial.stopReason = stopReason;
			if (errorMessage) partial.errorMessage = errorMessage;
			const message = snapshot();

			if (stopReason === "error" || stopReason === "aborted") {
				stream.push({ type: "error", reason: stopReason, error: message });
				stream.end(message);
			} else {
				stream.push({ type: "done", reason: "stop", message });
				stream.end(message);
			}
		};

		try {
			const baseBody = {
				model: model.id,
				metadata: {},
				reasoningEffort: options?.reasoning ?? "none",
				messages: context.messages
					.map((x) => {
						switch (x.role) {
							case "system":
								return undefined;
							case "user":
								return {
									role: "user",
									content: x.content,
								};
							case "assistant":
								return {
									role: "assistant",
									content: x.content.map((content) => {
										switch (content.type) {
											case "toolCall":
												return {
													state: "call",
													toolArguments: JSON.stringify(content.arguments),
													toolCallId: content.id,
													toolName: content.name,
													type: "tool-invocation",
												};
											case "text":
												return {
													type: "text",
													text: content.text,
												};
											case "thinking":
												return;
										}
									}),
								};
						}
					})
					.filter((x) => x !== undefined),
				canUseTools: true,
				canUseApproxLocation: null,
				canDelegateImageGeneration: null,
				replySuggestionsVersion: 1,
				canShowGreeting: true,
			};

			const replaced = await options?.onPayload?.(baseBody, model);
			const requestBody = JSON.stringify(replaced === undefined ? baseBody : replaced);

			const startedAt = Date.now();
			const solved = await solveChallenge(JOURNEY_ID);
			const vqd = await finalizeVqd(solved, startedAt);
			const vqdHash = btoa(JSON.stringify(vqd));

			const response = await fetchImpl("https://duck.ai/duckchat/v1/chat", {
				headers: requestHeaders(vqdHash),
				method: "POST",
				referrer: "https://duck.ai/",
				signal: options?.signal,
				body: requestBody,
			});

			await options?.onResponse?.(
				{ status: response.status, headers: Object.fromEntries(response.headers.entries()) },
				model,
			);

			if (!response.ok) {
				throw new Error(`HTTP ${response.status}: ${await response.text()}`);
			}
			if (!response.body) {
				throw new Error("Streaming response body is unavailable");
			}

			stream.push({ type: "start", partial: snapshot() });

			const reader = response.body.getReader();
			const decoder = new TextDecoder();
			let buffer = "";

			async function handleEvent(message: { event: string; data: string }) {
				if (message.data === "[DONE]") {
					finish("stop");
					return;
				}
				if (message.data.startsWith("[CHAT_TITLE:")) {
					return;
				}

				const payload = JSON.parse(message.data);
				await options?.onProviderStreamEvent?.(payload, model);

				if (payload?.action === "error") {
					throw new Error(payload.type ?? payload.message ?? "duck.ai stream error");
				}
				if (typeof payload?.message !== "string" || payload.message.length === 0) {
					return;
				}

				if (textIndex === -1) {
					textIndex = partial.content.length;
					partial.content.push({ type: "text", text: "" });
					stream.push({ type: "text_start", contentIndex: textIndex, partial: snapshot() });
				}
				const block = partial.content[textIndex];
				if (block?.type === "text") {
					block.text += payload.message;
				}
				if (typeof payload.id === "string") partial.responseId = payload.id;
				if (typeof payload.model === "string") partial.responseModel = payload.model;

				stream.push({
					type: "text_delta",
					contentIndex: textIndex,
					delta: payload.message,
					partial: snapshot(),
				});
			}

			async function dispatch(block: string) {
				let event = "message";
				const data: string[] = [];

				for (const line of block.split(/\r\n|\r|\n/)) {
					if (!line || line.startsWith(":")) continue;

					const colon = line.indexOf(":");
					const field = colon < 0 ? line : line.slice(0, colon);
					let value = colon < 0 ? "" : line.slice(colon + 1);
					if (value.startsWith(" ")) value = value.slice(1);

					if (field === "event") event = value;
					if (field === "data") data.push(value);
				}

				if (data.length) await handleEvent({ event, data: data.join("\n") });
			}

			while (!finished) {
				const { value, done } = await reader.read();
				buffer += decoder.decode(value, { stream: !done });

				const blocks = buffer.split(/\r\n\r\n|\n\n|\r\r/);
				buffer = blocks.pop()!;

				for (const block of blocks) {
					if (finished) break;
					await dispatch(block);
				}

				if (done) {
					if (buffer && !finished) await dispatch(buffer);
					finish("stop");
					break;
				}
			}
		} catch (error) {
			if (options?.signal?.aborted) {
				finish("aborted", error instanceof Error ? error.message : "Request was aborted");
			} else {
				finish("error", error instanceof Error ? error.message : String(error));
			}
		}
	})();

	return stream;
}

export default function (pi: ExtensionAPI): void {
	pi.registerProvider("duck-ai", {
		name: "Duck.AI",
		api: "duck-ai",
		baseUrl: API_BASE_URL,
		models: MODELS,
		streamSimple: (model, context, options) => {
			return streamDuckAI(model, context, options);
		},
	});
}
