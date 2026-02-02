/**
 * TxID Validation Patterns for Bangladesh Payment Gateways
 * 
 * bKash: 10 alphanumeric characters (e.g., "AB12CD34EF")
 * Nagad: 8-16 alphanumeric characters
 * Rocket: 10-15 alphanumeric characters
 * Bank Transfer: 10-30 alphanumeric with possible dashes
 * Crypto (TRC20/ERC20/BEP20): 64 hex characters for tx hash
 */

// Common fake/spam patterns to reject
const SPAM_PATTERNS = [
  /^1{6,}$/,           // 111111
  /^12{5,}$/,          // 121212...
  /^1234{2,}/,         // 123456...
  /^0{6,}$/,           // 000000
  /^a{6,}$/i,          // aaaaaa
  /^abc{2,}/i,         // abcabc...
  /^test/i,            // test...
  /^fake/i,            // fake...
  /^sent/i,            // sent
  /^done/i,            // done
  /^paid/i,            // paid
  /^yes/i,             // yes
  /^ok$/i,             // ok
  /^na$/i,             // na
  /^n\/a$/i,           // n/a
  /^none$/i,           // none
  /^null$/i,           // null
  /^undefined$/i,      // undefined
  /^transaction$/i,    // transaction
  /^txid$/i,           // txid
  /^hash$/i,           // hash
  /^payment$/i,        // payment
  /^complete/i,        // complete
  /^success/i,         // success
];

// Gateway-specific patterns
const GATEWAY_PATTERNS: Record<string, { pattern: RegExp; description: string; examples: string[] }> = {
  bKash: {
    pattern: /^[A-Z0-9]{10}$/i,
    description: "10 alphanumeric characters",
    examples: ["AB12CD34EF", "9K7X3M2L5P"]
  },
  Nagad: {
    pattern: /^[A-Z0-9]{8,16}$/i,
    description: "8-16 alphanumeric characters",
    examples: ["NAG12345678", "NG9876543210"]
  },
  Rocket: {
    pattern: /^[A-Z0-9]{10,15}$/i,
    description: "10-15 alphanumeric characters",
    examples: ["RKT1234567890", "ROCK987654321"]
  },
  Bank: {
    pattern: /^[A-Z0-9-]{10,30}$/i,
    description: "10-30 alphanumeric with dashes",
    examples: ["BANK-123456-789", "TRF2023120100123"]
  },
  TRC20: {
    pattern: /^[a-f0-9]{64}$/i,
    description: "64 hex characters (copy full transaction hash)",
    examples: ["a1b2c3d4e5f6...64 chars total"]
  },
  ERC20: {
    pattern: /^0x[a-f0-9]{64}$/i,
    description: "0x + 64 hex characters",
    examples: ["0xa1b2c3d4e5f6..."]
  },
  BEP20: {
    pattern: /^0x[a-f0-9]{64}$/i,
    description: "0x + 64 hex characters",
    examples: ["0xa1b2c3d4e5f6..."]
  },
};

export interface TxIdValidationResult {
  isValid: boolean;
  error?: string;
  warning?: string;
  detectedGateway?: string;
}

/**
 * Validate a Transaction ID
 * Returns validation result with error message if invalid
 */
export function validateTxId(txId: string, network?: string): TxIdValidationResult {
  const trimmed = txId.trim();
  
  // Empty check
  if (!trimmed) {
    return { isValid: false, error: "Transaction ID is required" };
  }
  
  // Length check
  if (trimmed.length < 8) {
    return { isValid: false, error: "Transaction ID is too short (min 8 characters)" };
  }
  
  if (trimmed.length > 100) {
    return { isValid: false, error: "Transaction ID is too long (max 100 characters)" };
  }
  
  // Spam/fake pattern check
  for (const pattern of SPAM_PATTERNS) {
    if (pattern.test(trimmed)) {
      return { isValid: false, error: "Invalid Transaction ID format. Please enter a real TxID from your wallet." };
    }
  }
  
  // Check if only numbers and too simple
  if (/^\d+$/.test(trimmed) && trimmed.length < 10) {
    return { isValid: false, error: "Transaction ID cannot be just numbers. Enter the full TxID from your payment app." };
  }
  
  // Check for sequential digits (like 12345678)
  if (/^(\d)\1*$/.test(trimmed) || /^(012|123|234|345|456|567|678|789)+/.test(trimmed)) {
    return { isValid: false, error: "Invalid Transaction ID. Please copy the real TxID from your transaction history." };
  }
  
  // Network-specific validation
  if (network && GATEWAY_PATTERNS[network]) {
    const gatewayPattern = GATEWAY_PATTERNS[network];
    if (!gatewayPattern.pattern.test(trimmed)) {
      return { 
        isValid: false, 
        error: `Invalid ${network} Transaction ID format. Expected: ${gatewayPattern.description}` 
      };
    }
    return { isValid: true, detectedGateway: network };
  }
  
  // Auto-detect gateway for general validation
  for (const [gateway, config] of Object.entries(GATEWAY_PATTERNS)) {
    if (config.pattern.test(trimmed)) {
      return { isValid: true, detectedGateway: gateway };
    }
  }
  
  // General alphanumeric pattern for unknown gateways
  if (/^[A-Z0-9-]{8,}$/i.test(trimmed)) {
    return { 
      isValid: true, 
      warning: "Gateway not detected - please ensure this is a valid transaction ID" 
    };
  }
  
  return { isValid: false, error: "Invalid Transaction ID format" };
}

/**
 * Extract TxIDs from bulk SMS text
 * Used by admin to paste bank SMS messages and extract TxIDs
 */
export function extractTxIdsFromSMS(smsText: string): Array<{ txId: string; amount?: number; line: string }> {
  const lines = smsText.trim().split('\n').filter(line => line.trim());
  const results: Array<{ txId: string; amount?: number; line: string }> = [];
  
  for (const line of lines) {
    const trimmed = line.trim();
    
    // Pattern 1: "TxID: XXXXX" or "Transaction ID: XXXXX"
    const txIdMatch = trimmed.match(/(?:TxID|Transaction\s*ID|TrxID|Ref|Reference)[:\s]+([A-Z0-9]{8,20})/i);
    if (txIdMatch) {
      const amountMatch = trimmed.match(/(?:BDT|Tk|৳|Taka)[\s.:]*([0-9,.]+)/i);
      results.push({
        txId: txIdMatch[1],
        amount: amountMatch ? parseFloat(amountMatch[1].replace(/,/g, '')) : undefined,
        line: trimmed
      });
      continue;
    }
    
    // Pattern 2: CSV format "TXID, AMOUNT" or "TXID AMOUNT"
    const parts = trimmed.split(/[,\t\s]+/);
    if (parts.length >= 1) {
      const potentialTxId = parts[0];
      if (/^[A-Z0-9]{8,20}$/i.test(potentialTxId)) {
        const amountStr = parts.find((p, i) => i > 0 && /^[0-9,.]+$/.test(p));
        results.push({
          txId: potentialTxId,
          amount: amountStr ? parseFloat(amountStr.replace(/,/g, '')) : undefined,
          line: trimmed
        });
      }
    }
  }
  
  return results;
}

/**
 * Get example TxID format for a network
 */
export function getTxIdFormatHint(network: string): string {
  const gateway = GATEWAY_PATTERNS[network];
  if (gateway) {
    return `Format: ${gateway.description}`;
  }
  return "Enter the Transaction ID from your payment confirmation";
}
