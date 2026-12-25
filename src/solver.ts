import { JSDOM } from "jsdom";
import { randomInt } from "node:crypto";

const ELEMENT_GETTERS_TO_SPOOF = ["offsetWidth", "offsetHeight", "scrollHeight"] as const;

export async function solve(code: string) {
	// function loggingProxy<T extends object>(o: T): T {
	// 	return new Proxy(o, {
	// 		apply(target, thisArg, argArray) {
	// 			console.log("call:", target, thisArg, argArray);
	// 			const r = Reflect.apply(target, thisArg, argArray);
	// 			return r instanceof Object ? loggingProxy(r) : r;
	// 		},
	// 		get(target, p, receiver) {
	// 			console.log("get:", p);
	// 			const r = Reflect.get(target, p, receiver);
	// 			return r;
	// 		},
	// 		set(target, p, newValue, receiver) {
	// 			console.log("set:", p, newValue);
	// 			const r = Reflect.set(target, p, newValue, receiver);
	// 			return r;
	// 		},
	// 	});
	// }
	const jd = new JSDOM(
		`<iframe id="jsa" sandbox="allow-scripts allow-same-origin" srcdoc="&lt;!DOCTYPE html&gt;
	&lt;html&gt;
	&lt;head&gt;
	&lt;meta http-equiv=&quot;Content-Security-Policy&quot; content=&quot;default-src 'none'; script-src 'unsafe-inline';&quot;&gt;
	&lt;/head&gt;
	&lt;body&gt;&lt;/body&gt;
	&lt;/html&gt;" style="position: absolute; left: -9999px; top: -9999px;"></iframe>`,
		{
			url: "https://duck.ai",
			runScripts: "outside-only",
			resources: {
				userAgent:
					"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36",
			},
			pretendToBeVisual: true,
		},
	);
	const frame = jd.window.frames[0]!;
	const proto = frame.window.HTMLElement.prototype;
	const origCR = proto.getBoundingClientRect;
	proto.getBoundingClientRect = new Proxy(origCR, {
		apply(target, thisArg: HTMLElement, argArray: []) {
			const a = Reflect.apply(target, thisArg, argArray);
			a.width = 14;
			a.height = 14;
			return a;
		},
		get(target, p) {
			return Reflect.get(target, p, target);
		},
	});
	for (const field of ELEMENT_GETTERS_TO_SPOOF) {
		const w = new WeakMap<HTMLElement, number>();
		// WHY IS JSDOM REPRESENTING THIS AS A GETTER???
		Object.defineProperty(proto, field, {
			get: new Proxy(Function.prototype as () => number, {
				apply(_, ta) {
					if (w.has(ta)) return w.get(ta);
					const v = randomInt(1, 9);
					w.set(ta, v);
					return v;
				},
			}),
		});
	}
	return frame.window.eval(code);
}
