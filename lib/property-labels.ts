// Shared by the form and the API, so both store labels the same way.
export const MAX_LABEL_LENGTH = 30;

export const cleanLabel = (value: unknown) =>
  typeof value === "string"
    ? value.trim().replace(/\s+/g, " ").slice(0, MAX_LABEL_LENGTH)
    : undefined;
