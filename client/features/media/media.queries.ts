"use client";

import { useMutation } from "@tanstack/react-query";
import { mediaApiRequest } from "./media.api";

export function useUploadMedia() {
  return useMutation({
    mutationFn: (source: File | string) =>
      typeof source === "string"
        ? mediaApiRequest.confirmUpload(source)
        : mediaApiRequest.upload(source),
  });
}
