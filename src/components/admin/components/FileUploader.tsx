import { useState, useRef, useCallback } from "react";
import { Upload, FileSpreadsheet, FileText, X, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export interface ParsedTransaction {
  txId: string;
  amount: number;
  rawLine?: string;
}

interface FileUploaderProps {
  onDataParsed: (data: ParsedTransaction[]) => void;
  className?: string;
}

export const FileUploader = ({ onDataParsed, className }: FileUploaderProps) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parseExcelFile = async (file: File): Promise<ParsedTransaction[]> => {
    try {
      const XLSX = await import("xlsx");
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as any[][];

      const transactions: ParsedTransaction[] = [];

      for (const row of rows) {
        if (row.length >= 2) {
          const txId = String(row[0] || "").trim();
          const amountStr = String(row[1] || "").replace(/[৳$,]/g, "");
          const amount = parseFloat(amountStr);

          if (txId && !isNaN(amount) && amount > 0) {
            transactions.push({ txId, amount, rawLine: row.join(", ") });
          }
        }
      }

      return transactions;
    } catch (error) {
      console.error("Excel parsing error:", error);
      throw new Error("Failed to parse Excel file");
    }
  };

  const parseTextFile = async (file: File): Promise<ParsedTransaction[]> => {
    const text = await file.text();
    const lines = text.trim().split("\n").filter((line) => line.trim());
    const transactions: ParsedTransaction[] = [];

    for (const line of lines) {
      const trimmed = line.trim();
      let parts = trimmed.split(/[,\t]+/).map((p) => p.trim());

      if (parts.length < 2) {
        parts = trimmed.split(/\s+/).filter((p) => p.length > 0);
      }

      if (parts.length >= 2) {
        const txId = parts[0];
        const amountStr = parts.find(
          (p, i) => i > 0 && /^[\d,.]+$/.test(p.replace(/[৳$]/g, ""))
        );

        if (amountStr) {
          const amount = parseFloat(amountStr.replace(/[৳$,]/g, ""));
          if (!isNaN(amount) && amount > 0) {
            transactions.push({ txId, amount, rawLine: trimmed });
          }
        }
      }
    }

    return transactions;
  };

  const handleFile = useCallback(
    async (file: File) => {
      const extension = file.name.split(".").pop()?.toLowerCase();
      const validExtensions = ["xlsx", "xls", "csv", "txt"];

      if (!validExtensions.includes(extension || "")) {
        toast.error("Invalid file type. Use .txt, .csv, or .xlsx");
        return;
      }

      setIsProcessing(true);
      setFileName(file.name);

      try {
        let transactions: ParsedTransaction[];

        if (extension === "xlsx" || extension === "xls") {
          transactions = await parseExcelFile(file);
        } else {
          transactions = await parseTextFile(file);
        }

        if (transactions.length === 0) {
          toast.error("No valid transactions found in file");
          setFileName(null);
        } else {
          toast.success(`Loaded ${transactions.length} transactions`);
          onDataParsed(transactions);
        }
      } catch (error) {
        toast.error("Failed to parse file");
        setFileName(null);
      }

      setIsProcessing(false);
    },
    [onDataParsed]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);

      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  const clearFile = () => {
    setFileName(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className={className}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.csv,.xlsx,.xls"
        onChange={handleInputChange}
        className="hidden"
      />

      {fileName ? (
        <div className="flex items-center justify-between p-3 rounded-lg bg-success/10 border border-success/20">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-success" />
            <span className="text-sm font-medium text-success truncate max-w-[200px]">
              {fileName}
            </span>
          </div>
          <button
            onClick={clearFile}
            className="p-1 hover:bg-destructive/20 rounded transition-colors"
          >
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>
      ) : (
        <div
          onClick={handleClick}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={cn(
            "border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-all",
            isDragging
              ? "border-primary bg-primary/5"
              : "border-border hover:border-primary/50 hover:bg-muted/30",
            isProcessing && "pointer-events-none opacity-50"
          )}
        >
          {isProcessing ? (
            <div className="flex flex-col items-center gap-2">
              <Loader2 className="w-8 h-8 text-primary animate-spin" />
              <span className="text-sm text-muted-foreground">
                Processing file...
              </span>
            </div>
          ) : (
            <>
              <div className="flex justify-center gap-2 mb-2">
                <Upload className="w-6 h-6 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground mb-1">
                Drop file or click to upload
              </p>
              <div className="flex items-center justify-center gap-3 text-xs text-muted-foreground/70">
                <span className="flex items-center gap-1">
                  <FileText className="w-3 h-3" /> .txt
                </span>
                <span className="flex items-center gap-1">
                  <FileText className="w-3 h-3" /> .csv
                </span>
                <span className="flex items-center gap-1">
                  <FileSpreadsheet className="w-3 h-3" /> .xlsx
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
