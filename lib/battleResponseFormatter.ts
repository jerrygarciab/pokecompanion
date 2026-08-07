/**
 * Battle response formatter for the Battle Assistant Agent.
 * Formats AI recommendation responses to fit within the 280-character limit.
 * If the response exceeds 280 characters, it is truncated at a word boundary
 * with "..." appended. The UI layer handles the [Explain More] button.
 */

export interface FormattedBattleResponse {
  /** The visible response text (≤ 280 chars) */
  shortResponse: string;
  /** The full response (if > 280 chars) */
  fullResponse: string | null;
  /** Whether the response was truncated */
  wasTruncated: boolean;
}

const MAX_LENGTH = 280;
const ELLIPSIS = '...';

/**
 * Formats a battle recommendation response.
 * If response is ≤ 280 chars: returns as-is with wasTruncated=false.
 * If response is > 280 chars: truncates at word boundary near 280 with "..." and wasTruncated=true.
 * The [Explain More] button is handled by the UI component, not this formatter.
 */
export function formatBattleResponse(rawResponse: string): FormattedBattleResponse {
  if (rawResponse.length <= MAX_LENGTH) {
    return {
      shortResponse: rawResponse,
      fullResponse: null,
      wasTruncated: false,
    };
  }

  // Find a word boundary near the limit, leaving room for "..."
  const truncateAt = MAX_LENGTH - ELLIPSIS.length;
  const lastSpace = rawResponse.lastIndexOf(' ', truncateAt);

  // If no space found (single very long word), hard-cut at the limit
  const cutIndex = lastSpace > 0 ? lastSpace : truncateAt;
  const shortResponse = rawResponse.slice(0, cutIndex) + ELLIPSIS;

  return {
    shortResponse,
    fullResponse: rawResponse,
    wasTruncated: true,
  };
}
