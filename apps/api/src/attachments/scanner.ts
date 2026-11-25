import { Injectable } from "@nestjs/common";

/**
 * Scan hook for uploaded bytes.
 * The only implementation records that nothing was scanned.
 * Do not treat scanStatus as a malware result.
 */
export interface AttachmentScanResult {
  status: "not_scanned";
}

export interface AttachmentScanner {
  inspect(input: { sizeBytes: number; contentType: string }): Promise<AttachmentScanResult>;
}

@Injectable()
export class NotScannedAttachmentScanner implements AttachmentScanner {
  async inspect(_input: { sizeBytes: number; contentType: string }): Promise<AttachmentScanResult> {
    return { status: "not_scanned" };
  }
}
