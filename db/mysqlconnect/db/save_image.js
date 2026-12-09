import { fileURLToPath } from "url"
import { unlink } from "fs/promises"
import crypto from "node:crypto"
import path from "path"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const uploadDir = path.join(__dirname, "../../../public/images")

// Look at the first bytes of the file, not the name or the type the browser claims.
export function findImageType(bytes) {
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    const isJpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    const text = (start, end) => String.fromCharCode(...bytes.slice(start, end))
    const isWebp = text(0, 4) === "RIFF" && text(8, 12) === "WEBP"

    if (isPng) return "png"
    if (isJpg) return "jpg"
    if (isWebp) return "webp"
    return null
}

export async function saveImage(file, location, type) {
    const imageType = findImageType(file.data)
    if (!imageType) {
        const err = new Error("Only jpg, png or webp images are allowed.")
        err.status = 400
        throw err
    }
    // The extension comes from the real file type, never from the uploaded name.
    const fileName = `${type}_${crypto.randomUUID()}.${imageType}`
    await file.mv(path.join(uploadDir, location, fileName))
    return `/images/${location}/${fileName}`
}

// Removes an image that saveImage returned, for example when saving to the database fails.
export async function deleteImage(imagePath) {
    await unlink(path.join(uploadDir, "..", imagePath))
}
