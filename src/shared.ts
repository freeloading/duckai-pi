export function randomJourneyID() {
	return Array.from(crypto.getRandomValues(new Uint8Array(16)), (e) =>
		e.toString(16).padStart(2, "0"),
	).join("");
}

export const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";

export async function getChallenge(journeyID = randomJourneyID()): Promise<string> {
	function send(): Promise<Response> {
		return fetch("https://duck.ai/duckchat/v1/status", {
			credentials: "include",
			headers: {
				"user-agent": UA,
				accept: "*/*",
				"accept-language": "en-US,en;q=0.9",
				"cache-control": "no-store",
				"x-vqd-accept": "1",
				"x-ddg-journey-id": journeyID,
				"sec-fetch-dest": "empty",
				"sec-fetch-mode": "cors",
				"sec-fetch-site": "same-origin",
			},
			referrer: "https://duck.ai/",
			method: "GET",
			mode: "cors",
		}).catch(send);
	}
	const req = await send();
	return atob(req.headers.get("x-vqd-hash-1")!);
}
