import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { UploadCloud, Loader2 } from "lucide-react";
import { cn } from "../lib/utils";

export function CsvUploader({ onUploadSuccess, userId }: { onUploadSuccess: (leads: any[]) => void, userId: string }) {
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    setIsUploading(true);
    setError(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("userId", userId);

    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Upload failed");
      }

      const data = await response.json();
      onUploadSuccess(data.leads);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setIsUploading(false);
    }
  }, [onUploadSuccess]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: onDrop as any,
    accept: {
      "text/csv": [".csv"],
      "application/vnd.ms-excel": [".csv"],
    },
    maxFiles: 1,
  } as any);

  return (
    <div
      {...getRootProps()}
      className={cn(
        "border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-all duration-200 ease-in-out",
        "bg-white/5 backdrop-blur-md border-white/20 hover:bg-white/10 hover:border-white/40",
        isDragActive && "border-blue-500 bg-blue-500/10"
      )}
    >
      <input {...getInputProps()} />
      <div className="flex flex-col items-center justify-center space-y-4">
        {isUploading ? (
          <Loader2 className="w-12 h-12 text-blue-400 animate-spin" />
        ) : (
          <UploadCloud className={cn("w-12 h-12", isDragActive ? "text-blue-400" : "text-gray-400")} />
        )}
        <div className="space-y-1">
          <p className="text-lg font-medium text-gray-200">
            {isUploading ? "Processing CSV..." : isDragActive ? "Drop the CSV here" : "Drag & drop your leads CSV"}
          </p>
          <p className="text-sm text-gray-400">
            Must contain "Company Name", "Website URL", and "Email" columns
          </p>
        </div>
        {error && <p className="text-red-400 text-sm mt-2">{error}</p>}
      </div>
    </div>
  );
}
