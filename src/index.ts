import {
	getCurrentSystemPrompt,
	getCurrentTools,
	type Api,
	type AssistantMessage,
	type JsonObject,
	type AssistantMessageEventStream,
	type Model,
	type SimpleStreamOptions,
	type TranscriptContext,
	type Usage,
} from "@earendil-works/pi-ai";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai/compat";
import type { ExtensionAPI, ProviderModelConfig } from "@earendil-works/pi-coding-agent";
import { MODELS as DAI_MODELS } from "./models";
import { solveChallenge } from "./solver";
import { randomJourneyID, UA } from "./shared";
import {
	buildToolInstructions,
	formatToolCallForPrompt,
	formatToolResult,
	getToolCallSyntax,
	parseAssistantText,
} from "./toolcall";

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

type DuckReasoningItem = {
	type: "reasoning";
	id: string;
	summaryText: string[];
	encryptedText?: string;
	sourceUpstreamId?: string;
	sourceModelId?: string;
	redacted?: boolean;
};

function parseDuckReasoningItem(signature: string | undefined): DuckReasoningItem | undefined {
	if (!signature) return undefined;
	try {
		const item = JSON.parse(signature) as Partial<DuckReasoningItem>;
		if (item.type !== "reasoning" || !Array.isArray(item.summaryText)) return undefined;
		return {
			type: "reasoning",
			id: typeof item.id === "string" ? item.id : "",
			summaryText: item.summaryText.filter((part): part is string => typeof part === "string"),
			...(typeof item.encryptedText === "string" ? { encryptedText: item.encryptedText } : {}),
			...(typeof item.sourceUpstreamId === "string" ? { sourceUpstreamId: item.sourceUpstreamId } : {}),
			...(typeof item.sourceModelId === "string" ? { sourceModelId: item.sourceModelId } : {}),
			...(typeof item.redacted === "boolean" ? { redacted: item.redacted } : {}),
		};
	} catch {
		return undefined;
	}
}

function normalizeSummaryText(value: unknown): string[] {
	if (typeof value === "string") return [value];
	if (!Array.isArray(value)) return [];
	return value
		.map((part) => {
			if (typeof part === "string") return part;
			if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return part.text;
			return "";
		})
		.filter((part) => part.length > 0);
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
		let assistantText = "";
		let finished = false;
		let stopReason: "stop" | "length" | "toolUse" | "error" | "aborted" = "stop";
		const reasoningStates = new Map<
			string,
			{
				contentIndex: number;
				parts: Map<number, string>;
				rendered: string;
				closed: boolean;
			}
		>();
		let syntheticReasoningCounter = 0;

		const snapshot = (): AssistantMessage => ({
			...partial,
			content: partial.content.map((c) => ({ ...c })),
			usage: { ...partial.usage, cost: { ...partial.usage.cost } },
		});

		const finish = (
			finalReason: "stop" | "length" | "toolUse" | "error" | "aborted",
			errorMessage?: string,
		) => {
			if (finished) return;
			finished = true;

			for (const state of [...reasoningStates.values()].sort((a, b) => a.contentIndex - b.contentIndex)) {
				if (state.closed) continue;
				const block = partial.content[state.contentIndex];
				if (block?.type !== "thinking") continue;
				state.closed = true;
				stream.push({
					type: "thinking_end",
					contentIndex: state.contentIndex,
					content: block.thinking,
					partial: snapshot(),
				});
			}

			partial.stopReason = finalReason;
			if (errorMessage) partial.errorMessage = errorMessage;
			const message = snapshot();

			if (finalReason === "error" || finalReason === "aborted") {
				stream.push({ type: "error", reason: finalReason, error: message });
				stream.end(message);
			} else {
				stream.push({ type: "done", reason: finalReason, message });
				stream.end(message);
			}
		};

		try {
			const tools = getCurrentTools(context.messages);
			const systemPrompt = getCurrentSystemPrompt(context.messages);
			const toolSyntax = getToolCallSyntax(model.id);
			const additionalInstructions = [systemPrompt, buildToolInstructions(tools, toolSyntax)]
				.filter((part) => part.length > 0)
				.join("\n\n");
			const baseBody = {
				model: model.id,
				metadata: additionalInstructions
					? { customization: { additionalInstructions } }
					: {},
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
							case "toolResult":
								return {
									role: "user",
									content: [
										{
											type: "text",
											text: formatToolResult(
												x.toolCallId,
												x.toolName,
												x.isError,
												x.content,
											),
										},
									],
								};
							case "assistant": {
								const parts: Array<Record<string, unknown>> = [];
								const pushText = (text: string) => {
									const last = parts.at(-1);
									if (last?.type === "text" && typeof last.text === "string") {
										last.text += text;
									} else {
										parts.push({ type: "text", text });
									}
								};
								for (const content of x.content) {
									switch (content.type) {
										case "toolCall":
											pushText(formatToolCallForPrompt(content, toolSyntax));
											break;
										case "text":
											pushText(content.text);
											break;
										case "thinking": {
											const reasoning = parseDuckReasoningItem(content.thinkingSignature);
											if (reasoning) parts.push({ ...reasoning, state: "done" });
											break;
										}
									}
								}
								return {
									role: "assistant",
									content: "",
									parts,
								};
							}
						}
					})
					.filter((x) => x !== undefined),
				canUseTools: false,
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

			const flushAssistantText = () => {
				if (!assistantText) return;
				const segments = parseAssistantText(assistantText, tools, toolSyntax);
				assistantText = "";
				for (const segment of segments) {
					if (segment.type === "text") {
						if (!segment.text) continue;
						const contentIndex = partial.content.length;
						partial.content.push({ type: "text", text: "" });
						stream.push({ type: "text_start", contentIndex, partial: snapshot() });
						const block = partial.content[contentIndex];
						if (block?.type === "text") block.text = segment.text;
						stream.push({
							type: "text_delta",
							contentIndex,
							delta: segment.text,
							partial: snapshot(),
						});
						stream.push({
							type: "text_end",
							contentIndex,
							content: segment.text,
							partial: snapshot(),
						});
					} else {
						const toolCall = segment.toolCall;
						const contentIndex = partial.content.length;
						const block = {
							type: "toolCall" as const,
							id: toolCall.id,
							name: toolCall.name,
							arguments: {} as JsonObject,
						};
						partial.content.push(block);
						stream.push({ type: "toolcall_start", contentIndex, partial: snapshot() });
						const delta = JSON.stringify(toolCall.arguments);
						block.arguments = toolCall.arguments;
						stream.push({ type: "toolcall_delta", contentIndex, delta, partial: snapshot() });
						stream.push({
							type: "toolcall_end",
							contentIndex,
							toolCall: block,
							partial: snapshot(),
						});
						stopReason = "toolUse";
					}
				}
			};

			const getReasoningState = (id: string) => {
				let state = reasoningStates.get(id);
				if (!state) {
					const contentIndex = partial.content.length;
					partial.content.push({ type: "thinking", thinking: "" });
					state = { contentIndex, parts: new Map(), rendered: "", closed: false };
					reasoningStates.set(id, state);
					stream.push({ type: "thinking_start", contentIndex, partial: snapshot() });
				}
				return state;
			};

			const updateReasoningText = (
				state: { contentIndex: number; parts: Map<number, string>; rendered: string; closed: boolean },
				nextText: string,
			) => {
				if (state.closed) return;
				const block = partial.content[state.contentIndex];
				if (block?.type !== "thinking" || nextText === state.rendered) return;

				if (nextText.startsWith(state.rendered)) {
					const delta = nextText.slice(state.rendered.length);
					block.thinking = nextText;
					state.rendered = nextText;
					if (delta) {
						stream.push({
							type: "thinking_delta",
							contentIndex: state.contentIndex,
							delta,
							partial: snapshot(),
						});
					}
				} else {
					block.thinking = nextText;
					state.rendered = nextText;
					stream.push({
						type: "thinking_delta",
						contentIndex: state.contentIndex,
						delta: nextText,
						partial: snapshot(),
					});
				}
			};

			const renderReasoningParts = (parts: Map<number, string>) =>
				[...parts.entries()]
					.sort((a, b) => a[0] - b[0])
					.map(([, text]) => text)
					.filter((text) => text.length > 0)
					.join("\n\n");

			function handleReasoningEvent(payload: any) {
				const stateName = typeof payload.state === "string" ? payload.state : "done";
				const reasoningId =
					typeof payload.id === "string" && payload.id.length > 0
						? payload.id
						: stateName === "done"
							? `reasoning-${syntheticReasoningCounter++}`
							: "__reasoning__";

				if (stateName === "done") {
					const state = getReasoningState(reasoningId);
					if (state.closed) return;

					const summaryText = normalizeSummaryText(payload.summaryText);
					const finalText = summaryText.length > 0 ? summaryText.join("\n\n") : state.rendered;
					updateReasoningText(state, finalText);

					const block = partial.content[state.contentIndex];
					if (block?.type !== "thinking") return;

					const item: DuckReasoningItem = {
						type: "reasoning",
						id: reasoningId,
						summaryText,
						...(typeof payload.encryptedText === "string" ? { encryptedText: payload.encryptedText } : {}),
						...(typeof payload.sourceUpstreamId === "string"
							? { sourceUpstreamId: payload.sourceUpstreamId }
							: {}),
						...(typeof payload.sourceModelId === "string" ? { sourceModelId: payload.sourceModelId } : {}),
						...(typeof payload.redacted === "boolean" ? { redacted: payload.redacted } : {}),
					};

					block.thinking = finalText;
					block.thinkingSignature = JSON.stringify(item);
					if (payload.redacted === true) block.redacted = true;
					state.rendered = finalText;
					state.closed = true;
					stream.push({
						type: "thinking_end",
						contentIndex: state.contentIndex,
						content: block.thinking,
						partial: snapshot(),
					});
					return;
				}

				const state = getReasoningState(reasoningId);
				if (state.closed) return;
				const partIndex = typeof payload.partIndex === "number" ? payload.partIndex : 0;
				const text = typeof payload.text === "string" ? payload.text : "";

				switch (stateName) {
					case "text-delta":
						if (!text) return;
						state.parts.set(partIndex, (state.parts.get(partIndex) ?? "") + text);
						break;
					case "part-start":
						if (!state.parts.has(partIndex)) state.parts.set(partIndex, text);
						break;
					case "progress":
						state.parts.set(partIndex, text);
						break;
					case "text-done":
					case "part-end":
						if (!state.parts.has(partIndex) && text) state.parts.set(partIndex, text);
						break;
					default:
						return;
				}

				updateReasoningText(state, renderReasoningParts(state.parts));
			}

			async function handleEvent(message: { event: string; data: string }) {
				if (message.data === "[DONE]") {
					flushAssistantText();
					finish(stopReason);
					return;
				}
				if (message.data.startsWith("[CHAT_TITLE:")) {
					return;
				}
				const trimmedData = message.data.trim();
				if (!trimmedData.startsWith("{") && !trimmedData.startsWith("[")) {
					return;
				}

				const payload = JSON.parse(trimmedData);
				await options?.onProviderStreamEvent?.(payload, model);

				if (payload?.action === "error") {
					throw new Error(payload.type ?? payload.message ?? "duck.ai stream error");
				}
				if (typeof payload?.id === "string") partial.responseId = payload.id;
				if (typeof payload?.model === "string") partial.responseModel = payload.model;
				if (payload?.role === "reasoning") {
					handleReasoningEvent(payload);
					return;
				}
				if (typeof payload?.message !== "string" || payload.message.length === 0) {
					return;
				}
				assistantText += payload.message;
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
					if (!finished) {
						flushAssistantText();
						finish(stopReason);
					}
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
