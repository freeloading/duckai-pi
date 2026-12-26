import type { JsonObject, JsonValue, Tool, ToolCall } from "@earendil-works/pi-ai";

export type ToolCallSyntax = "anthropic" | "mistral" | "gemma" | "openai";

export type AssistantSegment =
	| { type: "text"; text: string }
	| { type: "toolCall"; toolCall: ToolCall };

export function getToolCallSyntax(modelId: string): ToolCallSyntax {
	const id = modelId.toLowerCase();
	if (id.includes("claude") || id.includes("anthropic")) return "anthropic";
	if (id.includes("mistral")) return "mistral";
	if (id.includes("gemma")) return "gemma";
	return "openai";
}

function schemaType(schema: any): string | undefined {
	if (typeof schema?.type === "string") return schema.type;
	if (Array.isArray(schema?.type)) {
		return schema.type.find((type: unknown) => typeof type === "string" && type !== "null");
	}
	if (schema?.properties) return "object";
	if (schema?.items) return "array";
	return undefined;
}

function coerceParameterValue(value: string, schema: any): unknown {
	const type = schemaType(schema);
	if (type === "string") return value;
	if (type === "integer") {
		const parsed = Number(value);
		return Number.isInteger(parsed) ? parsed : value;
	}
	if (type === "number") {
		const parsed = Number(value);
		return Number.isFinite(parsed) ? parsed : value;
	}
	if (type === "boolean") {
		if (value === "true") return true;
		if (value === "false") return false;
		return value;
	}
	if (type === "object" || type === "array") {
		try {
			return JSON.parse(value);
		} catch {
			return value;
		}
	}

	const trimmed = value.trim();
	if (!trimmed) return value;
	if (/^(true|false|null)$/.test(trimmed) || /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(trimmed)) {
		try {
			return JSON.parse(trimmed);
		} catch {
			return value;
		}
	}
	if (
		(trimmed.startsWith("{") && trimmed.endsWith("}")) ||
		(trimmed.startsWith("[") && trimmed.endsWith("]")) ||
		(trimmed.startsWith('"') && trimmed.endsWith('"'))
	) {
		try {
			return JSON.parse(trimmed);
		} catch {
			return value;
		}
	}
	return value;
}

function decodeXmlEntities(value: string): string {
	return value
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'")
		.replace(/&amp;/g, "&");
}

function escapeXmlText(value: string): string {
	return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeXmlAttribute(value: string): string {
	return escapeXmlText(value).replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function toolMapOf(tools: Tool[]): Map<string, Tool> {
	return new Map(tools.map((tool) => [tool.name, tool]));
}

function normalizeArguments(value: unknown): JsonObject | undefined {
	if (value === undefined || value === null || value === "") return {};
	if (typeof value === "string") {
		try {
			const parsed = JSON.parse(value);
			return normalizeArguments(parsed);
		} catch {
			return undefined;
		}
	}
	if (typeof value === "object" && !Array.isArray(value)) {
		return value as JsonObject;
	}
	return undefined;
}

function normalizeToolCall(value: unknown, toolMap: Map<string, Tool>): ToolCall | undefined {
	if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
	const raw = value as Record<string, any>;
	const fn = raw.function && typeof raw.function === "object" ? raw.function : undefined;
	const name = fn?.name ?? raw.name ?? raw.tool_name ?? raw.tool;
	if (typeof name !== "string" || !name) return undefined;
	if (toolMap.size > 0 && !toolMap.has(name)) return undefined;

	const rawArguments = fn?.arguments ?? raw.arguments ?? raw.parameters ?? raw.input ?? raw.args;
	const args = normalizeArguments(rawArguments);
	if (!args) return undefined;
	const id =
		typeof raw.id === "string" && raw.id.length > 0
			? raw.id
			: typeof raw.toolCallId === "string" && raw.toolCallId.length > 0
				? raw.toolCallId
				: `call_${crypto.randomUUID()}`;
	return { type: "toolCall", id, name, arguments: args };
}

function normalizeToolCallValue(value: unknown, toolMap: Map<string, Tool>): ToolCall[] | undefined {
	if (Array.isArray(value)) {
		if (value.length === 0) return undefined;
		const calls: ToolCall[] = [];
		for (const item of value) {
			const call = normalizeToolCall(item, toolMap);
			if (!call) return undefined;
			calls.push(call);
		}
		return calls;
	}
	if (value && typeof value === "object") {
		const record = value as Record<string, any>;
		if (Array.isArray(record.tool_calls)) {
			return normalizeToolCallValue(record.tool_calls, toolMap);
		}
		const call = normalizeToolCall(record, toolMap);
		if (call) return [call];
	}
	return undefined;
}

function parseJsonValueAt(text: string, start: number): { value: unknown; end: number } | undefined {
	const first = text[start];
	if (first !== "{" && first !== "[") return undefined;
	let depth = 0;
	let inString = false;
	let escaped = false;
	for (let i = start; i < text.length; i++) {
		const char = text[i]!;
		if (inString) {
			if (escaped) escaped = false;
			else if (char === "\\") escaped = true;
			else if (char === '"') inString = false;
			continue;
		}
		if (char === '"') {
			inString = true;
			continue;
		}
		if (char === "{" || char === "[") depth++;
		else if (char === "}" || char === "]") {
			depth--;
			if (depth === 0) {
				try {
					return { value: JSON.parse(text.slice(start, i + 1)), end: i + 1 };
				} catch {
					return undefined;
				}
			}
		}
	}
	return undefined;
}

function parseXmlInvocations(block: string, toolMap: Map<string, Tool>): ToolCall[] {
	const calls: ToolCall[] = [];
	const invokePattern = /<invoke\b([^>]*)>([\s\S]*?)<\/invoke>/gi;
	for (const match of block.matchAll(invokePattern)) {
		const attributes = match[1] ?? "";
		const body = match[2] ?? "";
		const nameMatch = /\bname\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(attributes);
		const name = nameMatch?.[1] ?? nameMatch?.[2];
		if (!name || (toolMap.size > 0 && !toolMap.has(name))) continue;
		const tool = toolMap.get(name);
		const args: JsonObject = {};
		const parameterPattern = /<parameter\b([^>]*)>([\s\S]*?)<\/parameter>/gi;
		for (const parameter of body.matchAll(parameterPattern)) {
			const paramAttributes = parameter[1] ?? "";
			const paramBody = parameter[2] ?? "";
			const paramNameMatch = /\bname\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(paramAttributes);
			const paramName = paramNameMatch?.[1] ?? paramNameMatch?.[2];
			if (!paramName) continue;
			const rawValue = decodeXmlEntities(paramBody).replace(/^\r?\n/, "").replace(/\r?\n$/, "");
			const schema = tool?.parameters && typeof tool.parameters === "object" ? (tool.parameters as any).properties?.[paramName] : undefined;
			args[paramName] = coerceParameterValue(rawValue, schema) as JsonValue;
		}
		calls.push({ type: "toolCall", id: `call_${crypto.randomUUID()}`, name, arguments: args });
	}
	return calls;
}

function parseJsonCandidateText(candidate: string, toolMap: Map<string, Tool>): ToolCall[] | undefined {
	const trimmed = candidate.trim();
	if (!trimmed) return undefined;
	try {
		return normalizeToolCallValue(JSON.parse(trimmed), toolMap);
	} catch {
		return undefined;
	}
}

function parseMarkerSegments(text: string, toolMap: Map<string, Tool>): AssistantSegment[] {
	const segments: AssistantSegment[] = [];
	let cursor = 0;
	while (cursor < text.length) {
		const candidates: Array<{ index: number; kind: "xml" | "tag" | "mistral" }> = [];
		const xmlIndex = text.indexOf("<function_calls", cursor);
		if (xmlIndex !== -1) candidates.push({ index: xmlIndex, kind: "xml" });
		const tagIndex = text.indexOf("<tool_call", cursor);
		if (tagIndex !== -1) candidates.push({ index: tagIndex, kind: "tag" });
		const mistralIndex = text.indexOf("[TOOL_CALLS]", cursor);
		if (mistralIndex !== -1) candidates.push({ index: mistralIndex, kind: "mistral" });
		if (candidates.length === 0) break;
		candidates.sort((a, b) => a.index - b.index);
		const next = candidates[0]!;

		if (next.index > cursor) {
			segments.push({ type: "text", text: text.slice(cursor, next.index) });
		}

		if (next.kind === "xml") {
			const closeIndex = text.indexOf("</function_calls>", next.index);
			const openEnd = text.indexOf(">", next.index);
			if (openEnd === -1 || closeIndex === -1) {
				segments.push({ type: "text", text: text.slice(next.index) });
				cursor = text.length;
				break;
			}
			const block = text.slice(openEnd + 1, closeIndex);
			const calls = parseXmlInvocations(block, toolMap);
			if (calls.length > 0) {
				for (const call of calls) segments.push({ type: "toolCall", toolCall: call });
				cursor = closeIndex + "</function_calls>".length;
			} else {
				cursor = openEnd + 1;
				segments.push({ type: "text", text: text.slice(next.index, cursor) });
			}
			continue;
		}

		if (next.kind === "tag") {
			const closeIndex = text.indexOf("</tool_call>", next.index);
			const openEnd = text.indexOf(">", next.index);
			if (openEnd === -1 || closeIndex === -1) {
				segments.push({ type: "text", text: text.slice(next.index) });
				cursor = text.length;
				break;
			}
			const inner = text.slice(openEnd + 1, closeIndex);
			const calls = parseJsonCandidateText(inner, toolMap);
			if (calls) {
				for (const call of calls) segments.push({ type: "toolCall", toolCall: call });
				cursor = closeIndex + "</tool_call>".length;
			} else {
				cursor = openEnd + 1;
				segments.push({ type: "text", text: text.slice(next.index, cursor) });
			}
			continue;
		}

		const markerEnd = next.index + "[TOOL_CALLS]".length;
		let valueStart = markerEnd;
		while (valueStart < text.length && /\s/.test(text[valueStart]!)) valueStart++;
		if (text.startsWith("```", valueStart)) {
			const newline = text.indexOf("\n", valueStart);
			if (newline !== -1) valueStart = newline + 1;
		}
		while (valueStart < text.length && /\s/.test(text[valueStart]!)) valueStart++;
		const parsed = parseJsonValueAt(text, valueStart);
		const calls = parsed ? normalizeToolCallValue(parsed.value, toolMap) : undefined;
		if (parsed && calls) {
			for (const call of calls) segments.push({ type: "toolCall", toolCall: call });
			cursor = parsed.end;
			if (text.startsWith("```", cursor)) cursor += 3;
		} else {
			segments.push({ type: "text", text: text.slice(next.index, markerEnd) });
			cursor = markerEnd;
		}
	}
	if (cursor < text.length) segments.push({ type: "text", text: text.slice(cursor) });
	return segments;
}

function parseJsonSegments(text: string, toolMap: Map<string, Tool>): AssistantSegment[] {
	const segments: AssistantSegment[] = [];
	let cursor = 0;
	while (cursor < text.length) {
		const fenceIndex = text.indexOf("```", cursor);
		let bracketIndex = -1;
		for (let i = cursor; i < text.length; i++) {
			if (text[i] === "{" || text[i] === "[") {
				bracketIndex = i;
				break;
			}
		}
		let nextIndex = -1;
		let kind: "fence" | "json" | undefined;
		if (fenceIndex !== -1 && (bracketIndex === -1 || fenceIndex < bracketIndex)) {
			nextIndex = fenceIndex;
			kind = "fence";
		} else if (bracketIndex !== -1) {
			nextIndex = bracketIndex;
			kind = "json";
		}
		if (kind === undefined) break;

		if (kind === "fence") {
			const closeFence = text.indexOf("```", nextIndex + 3);
			if (closeFence === -1) break;
			let contentStart = nextIndex + 3;
			const newline = text.indexOf("\n", contentStart);
			if (newline !== -1 && newline < closeFence) contentStart = newline + 1;
			const inner = text.slice(contentStart, closeFence);
			const calls = parseJsonCandidateText(inner, toolMap);
			if (calls) {
				if (nextIndex > cursor) segments.push({ type: "text", text: text.slice(cursor, nextIndex) });
				for (const call of calls) segments.push({ type: "toolCall", toolCall: call });
				cursor = closeFence + 3;
				continue;
			}
			segments.push({ type: "text", text: text.slice(cursor, Math.min(nextIndex + 3, text.length)) });
			cursor = Math.min(nextIndex + 3, text.length);
			continue;
		}

		const parsed = parseJsonValueAt(text, nextIndex);
		const calls = parsed ? normalizeToolCallValue(parsed.value, toolMap) : undefined;
		if (parsed && calls) {
			if (nextIndex > cursor) segments.push({ type: "text", text: text.slice(cursor, nextIndex) });
			for (const call of calls) segments.push({ type: "toolCall", toolCall: call });
			cursor = parsed.end;
		} else {
			segments.push({ type: "text", text: text.slice(cursor, Math.min(nextIndex + 1, text.length)) });
			cursor = Math.min(nextIndex + 1, text.length);
		}
	}
	if (cursor < text.length) segments.push({ type: "text", text: text.slice(cursor) });
	return segments;
}

function mergeTextSegments(segments: AssistantSegment[]): AssistantSegment[] {
	const result: AssistantSegment[] = [];
	for (const segment of segments) {
		const last = result.at(-1);
		if (segment.type === "text" && last?.type === "text") {
			last.text += segment.text;
		} else {
			result.push(segment.type === "text" ? { type: "text", text: segment.text } : segment);
		}
	}
	return result;
}

export function parseAssistantText(text: string, tools: Tool[], syntax: ToolCallSyntax): AssistantSegment[] {
	const toolMap = toolMapOf(tools);
	if (toolMap.size === 0 || !text) return [{ type: "text", text }];

	let segments = parseMarkerSegments(text, toolMap);
	if (syntax === "openai" || syntax === "gemma" || segments.every((segment) => segment.type === "text")) {
		segments = segments.flatMap((segment) =>
			segment.type === "text" ? parseJsonSegments(segment.text, toolMap) : [segment],
		);
	}
	segments = mergeTextSegments(segments);

	const hasToolCall = segments.some((segment) => segment.type === "toolCall");
	if (!hasToolCall) return [{ type: "text", text }];

	const cleaned: AssistantSegment[] = [];
	for (const segment of segments) {
		if (segment.type === "text") {
			const trimmed = segment.text.replace(/^[\s\n]+|[\s\n]+$/g, "");
			if (trimmed.length > 0) cleaned.push({ type: "text", text: trimmed });
		} else {
			cleaned.push(segment);
		}
	}
	return cleaned;
}

function toolInstructionsPrefix(syntax: ToolCallSyntax): string {
	const intro = [
		"You have access to the client tools listed below. These tools are real and are executed by the client application, even though they are not in your native function registry.",
		"Call them whenever a step is needed. Do not claim that you lack these tools: you invoke them by writing ordinary assistant text in the exact format below, and the client will parse and run it.",
	];
	switch (syntax) {
		case "anthropic":
			return [
				...intro,
				"Write tool calls as ordinary assistant text using this XML format (do not use any native tool channel):",
				'<function_calls>',
				'<invoke name="tool_name">',
				'<parameter name="argument_name">value</parameter>',
				"</invoke>",
				"</function_calls>",
				"For strings write the raw text; for objects, arrays, numbers, booleans and null write valid JSON. Put multiple <invoke> elements inside one <function_calls> block for multiple calls.",
			].join("\n");
		case "mistral":
			return [
				...intro,
				"Write tool calls as ordinary assistant text using only this format (do not use any native tool channel):",
				'[TOOL_CALLS] [{"name":"tool_name","arguments":{"argument_name":"value"}}]',
			].join("\n");
		case "gemma":
			return [
				...intro,
				"Write tool calls as ordinary assistant text using only this format (do not use any native tool channel):",
				'<tool_call>{"name":"tool_name","arguments":{"argument_name":"value"}}</tool_call>',
				"Use multiple <tool_call> blocks for multiple calls.",
			].join("\n");
		default:
			return [
				...intro,
				"Write tool calls as ordinary assistant text using only this JSON format (no markdown fence, no extra text, and do not use any native tool channel):",
				'{"name":"tool_name","arguments":{"argument_name":"value"}}',
				"Use a JSON array of these objects for multiple calls.",
			].join("\n");
	}
}

export function buildToolInstructions(tools: Tool[], syntax: ToolCallSyntax): string {
	if (tools.length === 0) return "";
	const sections = tools.map((tool) => {
		let schema = "{}";
		try {
			schema = JSON.stringify(tool.parameters ?? {});
		} catch {
			schema = "{}";
		}
		return `## ${tool.name}\n${tool.description ?? ""}\nParameters JSON Schema:\n${schema}`.trim();
	});
	return [toolInstructionsPrefix(syntax), "", "# Tools", "", ...sections].join("\n");
}

export function formatToolCallForPrompt(toolCall: ToolCall, syntax: ToolCallSyntax): string {
	const args = normalizeArguments(toolCall.arguments) ?? {};
	if (syntax === "anthropic") {
		const parameters = Object.entries(args)
			.map(([name, value]) => {
				const raw = typeof value === "string" ? value : JSON.stringify(value);
				return `<parameter name="${escapeXmlAttribute(name)}">${escapeXmlText(raw)}</parameter>`;
			})
			.join("");
		return `<function_calls><invoke name="${escapeXmlAttribute(toolCall.name)}">${parameters}</invoke></function_calls>`;
	}
	if (syntax === "mistral") {
		return `[TOOL_CALLS] ${JSON.stringify([{ name: toolCall.name, arguments: args }])}`;
	}
	if (syntax === "gemma") {
		return `<tool_call>${JSON.stringify({ name: toolCall.name, arguments: args })}</tool_call>`;
	}
	return JSON.stringify({ name: toolCall.name, arguments: args });
}

export function formatToolResult(
	toolCallId: string,
	toolName: string,
	isError: boolean,
	content: Array<{ type: string; text?: string }>,
): string {
	const parts: string[] = [];
	for (const item of content) {
		if (item.type === "text" && typeof item.text === "string") parts.push(item.text);
		else if (item.type === "image") parts.push("[image]");
	}
	const output = parts.join("\n");
	return [
		`Tool result for ${toolName} (toolCallId: ${toolCallId})${isError ? " [error]" : ""}:`,
		output,
	].join("\n");
}
