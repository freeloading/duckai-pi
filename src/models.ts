export type Models = Model[];

type Plan = "Free" | "Plus" | "Pro" | "Internal";
type ReasoningEffort = "none" | "low" | "medium";
type ModelType = "general" | "reasoning";

export interface Model {
	model: string;
	modelName: string;
	modelVariant: string;
	modelShortName: string;
	createdBy: string;
	modelType: ModelType;
	supportedReasoningEffort?: ReasoningEffort[];
	moderationLevel: string;
	availableTo: Plan[];
	inputCharLimit: number;
	inputImageSupport?: InputImageSupport;
	inputFileSupport?: InputFileSupport;
	settingId: string;
	supportedTools?: string[];
	pickerLayout?: PickerLayout;
	costRank: number;
	assistantPrefillUnsupported?: boolean;
	isOpenSource?: boolean;
	isEncrypted?: boolean;
}

export interface InputImageSupport {
	isAvailable: boolean;
	inputMessageLimits: InputMessageLimits;
	conversationLimits: ConversationLimits;
	maxDimension: number;
}

export interface InputMessageLimits {
	imageCount: number;
	textCharacters: number;
}

export interface ConversationLimits {
	totalImageCount: number;
}

export interface InputFileSupport {
	isAvailable: boolean;
	supportedMediaTypes: string[];
	limitsByAccessTier: LimitsByAccessTier;
}

export interface LimitsByAccessTier {
	FREE: Limits;
	PLUS: Limits;
	PRO: Limits;
	INTERNAL: Limits;
}

export interface Limits {
	maxFileSizeBytes: number;
	totalFileCount: number;
	combinedFileSize: number;
	maxPagesPerFile: number;
}

export interface PickerLayout {
	PLUS?: string;
	PRO?: string;
	INTERNAL?: string;
	FREE?: string;
}

export const MODELS = [
	{
		model: "gpt-6.1-terra",
		modelName: "GPT-6.1",
		modelVariant: "Terra",
		modelShortName: "6.1 Terra",
		createdBy: "OpenAI",
		modelType: "reasoning",
		supportedReasoningEffort: ["none", "low", "medium"],
		moderationLevel: "HIGH",
		availableTo: ["Plus", "Pro", "Internal"],
		inputCharLimit: 16e3,
		inputImageSupport: {
			isAvailable: !0,
			inputMessageLimits: {
				imageCount: 3,
				textCharacters: 4500,
			},
			conversationLimits: {
				totalImageCount: 10,
			},
			maxDimension: 1024,
		},
		inputFileSupport: {
			isAvailable: !0,
			supportedMediaTypes: ["application/pdf"],
			limitsByAccessTier: {
				FREE: {
					maxFileSizeBytes: 5242880,
					totalFileCount: 3,
					combinedFileSize: 5242880,
					maxPagesPerFile: 15,
				},
				PLUS: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 35,
				},
				PRO: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
				INTERNAL: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
			},
		},
		settingId: "296",
		supportedTools: [
			"BrowserListOpenTabs",
			"BrowserSwitchToTab",
			"BrowserSearchHistory",
			"BrowserReadTabContent",
			"BrowserFindInPage",
			"BrowserHighlightInPage",
			"BrowserPinTab",
			"BrowserOpenTab",
			"BrowserCloseTabs",
			"BrowserBookmarkTab",
			"BrowserSearchDownloads",
			"BrowserSearchBookmarks",
			"BrowserRequestAccess",
			"WebSearch",
			"RelatedSearchTerms",
			"FindInDocument",
			"ReadDocumentSelection",
			"ReadDocument",
			"LocationPrompt",
			"GenerateImage",
			"WritingBlocks",
			"ReadMemory",
		],
		pickerLayout: {
			PLUS: "EVERYDAY_USE",
			PRO: "EVERYDAY_USE",
			INTERNAL: "EVERYDAY_USE",
		},
		costRank: 7,
	},
	{
		model: "gpt-6-luna",
		modelName: "GPT-6",
		modelVariant: "Luna",
		modelShortName: "6 Luna",
		createdBy: "OpenAI",
		modelType: "reasoning",
		supportedReasoningEffort: ["none", "low"],
		moderationLevel: "HIGH",
		availableTo: ["Internal", "Free", "Plus", "Pro"],
		inputCharLimit: 16e3,
		inputImageSupport: {
			isAvailable: !0,
			inputMessageLimits: {
				imageCount: 3,
				textCharacters: 4500,
			},
			conversationLimits: {
				totalImageCount: 5,
			},
			maxDimension: 512,
		},
		inputFileSupport: {
			isAvailable: !0,
			supportedMediaTypes: ["application/pdf"],
			limitsByAccessTier: {
				FREE: {
					maxFileSizeBytes: 5242880,
					totalFileCount: 3,
					combinedFileSize: 5242880,
					maxPagesPerFile: 15,
				},
				PLUS: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 35,
				},
				PRO: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
				INTERNAL: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
			},
		},
		settingId: "291",
		supportedTools: [
			"BrowserListOpenTabs",
			"BrowserSwitchToTab",
			"BrowserSearchHistory",
			"BrowserReadTabContent",
			"BrowserFindInPage",
			"BrowserHighlightInPage",
			"BrowserPinTab",
			"BrowserOpenTab",
			"BrowserCloseTabs",
			"BrowserBookmarkTab",
			"BrowserSearchDownloads",
			"BrowserSearchBookmarks",
			"BrowserRequestAccess",
			"WebSearch",
			"RelatedSearchTerms",
			"FindInDocument",
			"ReadDocumentSelection",
			"ReadDocument",
			"LocationPrompt",
			"GenerateImage",
			"WritingBlocks",
			"ReadMemory",
		],
		pickerLayout: {
			FREE: "EVERYDAY_USE",
		},
		costRank: 1,
	},
	{
		model: "gpt-5.4-mini",
		modelName: "GPT-5.4",
		modelVariant: "mini",
		modelShortName: "5.4 mini",
		createdBy: "OpenAI",
		modelType: "reasoning",
		supportedReasoningEffort: ["none", "low", "medium"],
		moderationLevel: "HIGH",
		availableTo: ["Free", "Plus", "Pro", "Internal"],
		inputCharLimit: 16e3,
		inputImageSupport: {
			isAvailable: !0,
			inputMessageLimits: {
				imageCount: 3,
				textCharacters: 4500,
			},
			conversationLimits: {
				totalImageCount: 5,
			},
			maxDimension: 512,
		},
		inputFileSupport: {
			isAvailable: !0,
			supportedMediaTypes: ["application/pdf"],
			limitsByAccessTier: {
				FREE: {
					maxFileSizeBytes: 5242880,
					totalFileCount: 3,
					combinedFileSize: 5242880,
					maxPagesPerFile: 15,
				},
				PLUS: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 35,
				},
				PRO: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
				INTERNAL: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
			},
		},
		settingId: "262",
		supportedTools: [
			"WebSearch",
			"RelatedSearchTerms",
			"FindInDocument",
			"ReadDocumentSelection",
			"ReadDocument",
			"LocationPrompt",
			"GenerateImage",
			"WritingBlocks",
		],
		pickerLayout: {
			FREE: "USES_LIMITS_FASTER",
		},
		costRank: 6,
	},
	{
		model: "gpt-6.2-sol",
		modelName: "GPT-6.2",
		modelVariant: "Sol",
		modelShortName: "6.2-Sol",
		createdBy: "OpenAI",
		modelType: "reasoning",
		supportedReasoningEffort: ["none", "low", "medium"],
		moderationLevel: "HIGH",
		availableTo: ["Pro", "Internal"],
		inputCharLimit: 16e3,
		inputImageSupport: {
			isAvailable: !0,
			inputMessageLimits: {
				imageCount: 3,
				textCharacters: 4500,
			},
			conversationLimits: {
				totalImageCount: 10,
			},
			maxDimension: 1024,
		},
		inputFileSupport: {
			isAvailable: !0,
			supportedMediaTypes: ["application/pdf"],
			limitsByAccessTier: {
				FREE: {
					maxFileSizeBytes: 5242880,
					totalFileCount: 3,
					combinedFileSize: 5242880,
					maxPagesPerFile: 15,
				},
				PLUS: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 35,
				},
				PRO: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
				INTERNAL: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
			},
		},
		settingId: "297",
		supportedTools: [
			"BrowserListOpenTabs",
			"BrowserSwitchToTab",
			"BrowserSearchHistory",
			"BrowserReadTabContent",
			"BrowserFindInPage",
			"BrowserHighlightInPage",
			"BrowserPinTab",
			"BrowserOpenTab",
			"BrowserCloseTabs",
			"BrowserBookmarkTab",
			"BrowserSearchDownloads",
			"BrowserSearchBookmarks",
			"BrowserRequestAccess",
			"WebSearch",
			"RelatedSearchTerms",
			"FindInDocument",
			"ReadDocumentSelection",
			"ReadDocument",
			"LocationPrompt",
			"GenerateImage",
			"WritingBlocks",
			"ReadMemory",
		],
		pickerLayout: {
			PRO: "USES_LIMITS_FASTER",
			INTERNAL: "USES_LIMITS_FASTER",
		},
		costRank: 8,
	},
	{
		model: "claude-sonnet-5-5",
		modelName: "Claude",
		modelVariant: "Sonnet 5.5",
		modelShortName: "Sonnet 5.5",
		createdBy: "Anthropic",
		modelType: "reasoning",
		supportedReasoningEffort: ["none", "low"],
		moderationLevel: "HIGH",
		availableTo: ["Plus", "Pro", "Internal"],
		inputCharLimit: 16e3,
		inputImageSupport: {
			isAvailable: !0,
			inputMessageLimits: {
				imageCount: 3,
				textCharacters: 4500,
			},
			conversationLimits: {
				totalImageCount: 10,
			},
			maxDimension: 1024,
		},
		inputFileSupport: {
			isAvailable: !0,
			supportedMediaTypes: ["application/pdf"],
			limitsByAccessTier: {
				FREE: {
					maxFileSizeBytes: 5242880,
					totalFileCount: 3,
					combinedFileSize: 5242880,
					maxPagesPerFile: 15,
				},
				PLUS: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 35,
				},
				PRO: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
				INTERNAL: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
			},
		},
		settingId: "293",
		supportedTools: [
			"WebSearch",
			"RelatedSearchTerms",
			"FindInDocument",
			"ReadDocumentSelection",
			"ReadDocument",
			"LocationPrompt",
			"GenerateImage",
			"WritingBlocks",
			"ReadMemory",
		],
		assistantPrefillUnsupported: !0,
		pickerLayout: {
			PLUS: "USES_LIMITS_FASTER",
		},
		costRank: 9,
	},
	{
		model: "claude-haiku-5-5",
		modelName: "Claude",
		modelVariant: "Haiku 5.5",
		modelShortName: "Haiku 5.5",
		createdBy: "Anthropic",
		modelType: "reasoning",
		supportedReasoningEffort: ["none", "low"],
		moderationLevel: "HIGH",
		availableTo: ["Free", "Plus", "Pro", "Internal"],
		inputCharLimit: 16e3,
		inputImageSupport: {
			isAvailable: !0,
			inputMessageLimits: {
				imageCount: 3,
				textCharacters: 4500,
			},
			conversationLimits: {
				totalImageCount: 5,
			},
			maxDimension: 512,
		},
		inputFileSupport: {
			isAvailable: !0,
			supportedMediaTypes: ["application/pdf"],
			limitsByAccessTier: {
				FREE: {
					maxFileSizeBytes: 5242880,
					totalFileCount: 3,
					combinedFileSize: 5242880,
					maxPagesPerFile: 15,
				},
				PLUS: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 35,
				},
				PRO: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
				INTERNAL: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
			},
		},
		settingId: "295",
		supportedTools: [
			"WebSearch",
			"RelatedSearchTerms",
			"FindInDocument",
			"ReadDocumentSelection",
			"ReadDocument",
			"LocationPrompt",
			"GenerateImage",
			"ReadMemory",
		],
		assistantPrefillUnsupported: !0,
		pickerLayout: {
			FREE: "USES_LIMITS_FASTER",
		},
		costRank: 2,
	},
	{
		model: "claude-opus-5-5",
		modelName: "Claude",
		modelVariant: "Opus 5.5",
		modelShortName: "Opus 5.5",
		createdBy: "Anthropic",
		modelType: "reasoning",
		supportedReasoningEffort: ["none", "low", "medium"],
		moderationLevel: "HIGH",
		availableTo: ["Pro", "Internal"],
		inputCharLimit: 16e3,
		inputImageSupport: {
			isAvailable: !0,
			inputMessageLimits: {
				imageCount: 3,
				textCharacters: 4500,
			},
			conversationLimits: {
				totalImageCount: 10,
			},
			maxDimension: 1024,
		},
		inputFileSupport: {
			isAvailable: !0,
			supportedMediaTypes: ["application/pdf"],
			limitsByAccessTier: {
				FREE: {
					maxFileSizeBytes: 5242880,
					totalFileCount: 3,
					combinedFileSize: 5242880,
					maxPagesPerFile: 15,
				},
				PLUS: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 35,
				},
				PRO: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
				INTERNAL: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
			},
		},
		settingId: "294",
		supportedTools: [
			"BrowserListOpenTabs",
			"BrowserSwitchToTab",
			"BrowserSearchHistory",
			"BrowserReadTabContent",
			"BrowserFindInPage",
			"BrowserHighlightInPage",
			"BrowserPinTab",
			"BrowserOpenTab",
			"BrowserCloseTabs",
			"BrowserBookmarkTab",
			"BrowserSearchDownloads",
			"BrowserSearchBookmarks",
			"BrowserRequestAccess",
			"WebSearch",
			"RelatedSearchTerms",
			"FindInDocument",
			"ReadDocumentSelection",
			"ReadDocument",
			"GenerateImage",
			"WritingBlocks",
			"ReadMemory",
		],
		assistantPrefillUnsupported: !0,
		pickerLayout: {
			PRO: "USES_LIMITS_FASTER",
			INTERNAL: "USES_LIMITS_FASTER",
		},
		costRank: 10,
	},
	{
		model: "mistral-small-2603",
		modelName: "Mistral",
		modelVariant: "Small 4",
		modelShortName: "Mistral",
		createdBy: "Mistral AI",
		modelType: "general",
		moderationLevel: "LOW",
		availableTo: ["Free", "Plus", "Pro", "Internal"],
		isOpenSource: !0,
		inputCharLimit: 16e3,
		settingId: "6",
		costRank: 3,
	},
	{
		model: "tinfoil/gpt-oss-120b",
		modelName: "gpt-oss",
		modelVariant: "120B",
		modelShortName: "gpt-oss",
		createdBy: "OpenAI",
		modelType: "reasoning",
		supportedReasoningEffort: ["low"],
		moderationLevel: "HIGH",
		availableTo: ["Free", "Plus", "Pro", "Internal"],
		isOpenSource: !0,
		isEncrypted: !0,
		inputCharLimit: 16e3,
		settingId: "251",
		supportedTools: [
			"WebSearch",
			"LocationPrompt",
			"FindInDocument",
			"ReadDocumentSelection",
			"ReadDocument",
		],
		costRank: 4,
	},
	{
		model: "tinfoil/gemma4-31b",
		modelName: "Gemma 4",
		modelVariant: "31B",
		modelShortName: "Gemma",
		createdBy: "Google",
		modelType: "reasoning",
		supportedReasoningEffort: ["none", "low"],
		moderationLevel: "LOW",
		availableTo: ["Internal", "Free", "Plus", "Pro"],
		isOpenSource: !0,
		isEncrypted: !0,
		inputCharLimit: 16e3,
		inputImageSupport: {
			isAvailable: !0,
			inputMessageLimits: {
				imageCount: 3,
				textCharacters: 4500,
			},
			conversationLimits: {
				totalImageCount: 5,
			},
			maxDimension: 512,
		},
		inputFileSupport: {
			isAvailable: !1,
			supportedMediaTypes: ["application/pdf"],
			limitsByAccessTier: {
				FREE: {
					maxFileSizeBytes: 5242880,
					totalFileCount: 3,
					combinedFileSize: 5242880,
					maxPagesPerFile: 15,
				},
				PLUS: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 35,
				},
				PRO: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
				INTERNAL: {
					maxFileSizeBytes: 26214400,
					totalFileCount: 5,
					combinedFileSize: 26214400,
					maxPagesPerFile: 50,
				},
			},
		},
		settingId: "270",
		supportedTools: [
			"WebSearch",
			"LocationPrompt",
			"FindInDocument",
			"ReadDocumentSelection",
			"ReadDocument",
			"ReadMemory",
		],
		costRank: 5,
	},
];
