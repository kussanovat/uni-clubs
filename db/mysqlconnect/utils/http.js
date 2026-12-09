/** Read and normalize a string field from req.body, returning fallback when omitted. */
export function readBodyField(req, field, fallback = "") {
    const value = req.body?.[field]
    if (value === undefined) return fallback
    return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : ""
}
