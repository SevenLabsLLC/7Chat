import { useEffect, useId, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { errorText } from "@/lib/errors";
import { mediaUrl } from "@/lib/media";

export function ImageFileControl({
  label,
  url,
  size,
  frameClassName,
  preview = true,
  onFile,
  onRemove,
}: {
  label: string;
  url: string | null | undefined;
  size: number;
  frameClassName: string;
  preview?: boolean;
  onFile: (file: File) => Promise<void>;
  onRemove: () => Promise<void>;
}) {
  const inputId = useId();
  const src = mediaUrl(url, size);
  const [broken, setBroken] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setBroken(false);
  }, [url]);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPending(true);
    setError(null);
    try {
      await onFile(file);
    } catch (caught) {
      setError(errorText(caught, "The image was not saved."));
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    setPending(true);
    setError(null);
    try {
      await onRemove();
    } catch (caught) {
      setError(errorText(caught, "The image was not removed."));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-3">
      <label className="block text-sm" htmlFor={inputId}>
        <span className="text-muted">{label}</span>
        {preview && src && !broken ? (
          <img src={src} alt="" className={`mt-1 object-cover ${frameClassName}`} onError={() => setBroken(true)} />
        ) : null}
        {preview && (!src || broken) ? <span className={`mt-1 block bg-surface-2 ${frameClassName}`} /> : null}
        <input
          id={inputId}
          className="mt-2 block w-full text-sm"
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          disabled={pending}
          onChange={(event) => void choose(event)}
        />
      </label>
      <p className="mt-1 text-xs text-muted">PNG, JPEG, GIF, or WebP. A small image is not enlarged.</p>
      {url ? (
        <Button className="mt-2" type="button" variant="secondary" size="sm" disabled={pending} onClick={() => void remove()}>
          Remove
        </Button>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
