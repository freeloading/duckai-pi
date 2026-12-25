import type {
	Api,
	AssistantMessageEventStream,
	Model,
	SimpleStreamOptions,
	TranscriptContext,
} from "@earendil-works/pi-ai";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai/compat";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const API_BASE_URL = "https://duck.ai/duckchat/v1/";
const MAX_OUTPUT_TOKENS = 8192;
const CONTEXT_WINDOW = 131072;
const MODEL_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

const MODELS = [
	{
		type: "chat" as const,
		id: "gpt-6-luna",
		name: "GPT 6 Luna",
		reasoning: false,
		input: ["text", "image"] as ("text" | "image")[],
		cost: MODEL_COST,
		contextWindow: CONTEXT_WINDOW,
		maxTokens: MAX_OUTPUT_TOKENS,
	},
];

function requestHeaders(): Record<string, string> {
	return {
		accept: "text/event-stream",
		"accept-language": "en-US,en;q=0.9",
		"content-type": "application/json",
		priority: "u=1, i",
		// "x-ddg-journey-id": "6ee0c39c18758efdeabdd8677e2d267c",
		"x-duckai-consent-purposes": "user-location,image-generation,web-search",
		"x-duckai-continuation": "resubmit-context",
		"x-duckai-response-id": crypto.randomUUID(),
		"x-duckai-tool-approval": "web-search",
		// "x-fe-signals": ".",
		// "x-fe-version": ".",
		"x-vqd-hash-1": "initial",
		Referer: "https://duck.ai/",
		origin: "https://duck.ai",
	};
}

function streamDuckAI(
	model: Model<Api>,
	context: TranscriptContext,
	options?: SimpleStreamOptions,
): AssistantMessageEventStream {
	const fetchImpl = options?.fetch ?? fetch;

	const stream = createAssistantMessageEventStream();
	fetchImpl.preconnect("https://duck.ai:8080", {
		dns: true,
		https: true,
	});
	const body = JSON.stringify({
		model: "gpt-6-luna",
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
			.filter((x) => /*filter out reasoning*/ x != undefined),
		canUseTools: true,
		canUseApproxLocation: null,
		canDelegateImageGeneration: null,
		replySuggestionsVersion: 1,
		canShowGreeting: true,
		// durableStream: {
		// 	messageId: crypto.randomUUID(),
		// 	conversationId: options?.sessionId ?? crypto.randomUUID(),
		// 	// publicKey: {
		// 	// 	alg: "RSA-OAEP-256",
		// 	// 	e: "AQAB",
		// 	// 	ext: true,
		// 	// 	key_ops: ["encrypt"],
		// 	// 	kty: "RSA",
		// 	// 	n: "whILjpIxk410KP5qUtAvBY2Tkegf9OjR0zNBgCeKbu6tLjCBFyuM2lzvHDnqZK5VxgiAO_bkG6XugXj6fyB8asXN0I6Vi9UzAB5lVOhZna0ZetAuPMYMX2Wc38GE0CPEMi2OiEI_I5-z9D0fSQkEuTRIf0CL9n78lZzTnUR1OTJKoSJW-kssOYOcT1yS-QucVjumz-fUHamYRRk1hwdcOYJSjoqlpIFYtz9GlwmdP4YS6mu-_hM4tsymQVBGjzKgWANVjdqFP0a4Dlqcy6CYQKv-T0y24dxG3tYBQlhKUgUahedtsK3-PU8cXRClHHZDF84c_4WQCigIg7EMKohdHw",
		// 	// 	use: "enc",
		// 	// },
		// },
	});
	console.log(body);
	fetchImpl("https://duck.ai/duckchat/v1/chat", {
		headers: requestHeaders(),
		method: "POST",
		referrer: "https://duck.ai/",
		signal: options?.signal,
		body: body,
	}).then(async (response) => {
		if (!response.ok) {
			throw new Error(`HTTP ${response.status}: ${await response.text()}`);
		}
		if (!response.body) {
			throw new Error("Streaming response body is unavailable");
		}
		interface SSEEvent {
			event: string;
			data: string;
		}

		const reader = response.body.getReader();
		const decoder = new TextDecoder();
		let buffer = "";

		function dispatch(block: string) {
			let event = "message";
			const data = [];

			for (const line of block.split(/\r\n|\r|\n/)) {
				if (!line || line.startsWith(":")) continue; // blank lines/comments

				const colon = line.indexOf(":");
				const field = colon < 0 ? line : line.slice(0, colon);
				let value = colon < 0 ? "" : line.slice(colon + 1);
				if (value.startsWith(" ")) value = value.slice(1);

				if (field === "event") event = value;
				if (field === "data") data.push(value);
			}

			if (data.length) {
				handleEvent({ event, data: data.join("\n") });
			}
		}

		while (true) {
			const { value, done } = await reader.read();
			buffer += decoder.decode(value, { stream: !done });

			// SSE events end at a blank line; retain any incomplete tail.
			const blocks = buffer.split(/\r\n\r\n|\n\n|\r\r/);
			buffer = blocks.pop()!;

			for (const block of blocks) dispatch(block);

			if (done) {
				if (buffer) dispatch(buffer); // process a final event without a trailing blank line
				break;
			}
		}

		function handleEvent(message: SSEEvent) {
			console.log(message.event, message.data);
			// Parse JSON here if your server sends JSON in data:
			// const payload = JSON.parse(message.data);
		}
	});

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
