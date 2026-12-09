export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 128

/** Evaluate password strength against Easy, Medium, and Reliable standards. */
export function evaluatePasswordStrength(password) {
    if (typeof password !== "string" || password.length === 0) {
        return {
            level: "none",
            label: "",
            score: 0,
            valid: false,
            checks: {
                minLength: false,
                hasLower: false,
                hasUpper: false,
                hasNumber: false,
                hasSpecial: false
            }
        }
    }

    const checks = {
        minLength: password.length >= PASSWORD_MIN_LENGTH,
        hasLower: /[a-z]/.test(password),
        hasUpper: /[A-Z]/.test(password),
        hasNumber: /\d/.test(password),
        hasSpecial: /[^A-Za-z0-9]/.test(password)
    }

    const classes = [checks.hasLower, checks.hasUpper, checks.hasNumber, checks.hasSpecial].filter(Boolean).length

    if (!checks.minLength || classes <= 1) {
        return { level: "easy", label: "Easy", score: 1, valid: false, checks }
    }

    if (
        (checks.hasLower && checks.hasUpper && checks.hasNumber && checks.hasSpecial) ||
        (password.length >= 12 && classes >= 3)
    ) {
        return { level: "reliable", label: "Reliable", score: 3, valid: true, checks }
    }

    return { level: "medium", label: "Medium", score: 2, valid: true, checks }
}

/** Validate a user password meets minimum Medium/Reliable standards and length limits. */
export function validatePassword(password) {
    if (typeof password !== "string" || password.length === 0) {
        return { valid: false, error: "Please enter a password.", strength: evaluatePasswordStrength("") }
    }
    if (password.length > PASSWORD_MAX_LENGTH) {
        return {
            valid: false,
            error: `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.`,
            strength: evaluatePasswordStrength(password)
        }
    }

    const strength = evaluatePasswordStrength(password)
    if (!strength.valid) {
        return {
            valid: false,
            error: "Password is too easy. Use at least 8 characters with a mix of letters, numbers, or symbols (Medium or Reliable).",
            strength
        }
    }

    return { valid: true, strength }
}

/** Validate and normalize a user nickname/username. */
export function validateUsername(username) {
    if (typeof username !== "string") {
        return { valid: false, username: "", error: "Please choose a nickname (3-30 characters)." }
    }
    const normalized = username.trim()
    if (!/^[a-zA-Z0-9._-]{3,30}$/.test(normalized)) {
        return {
            valid: false,
            username: normalized,
            error: "Nickname must be 3-30 characters and use only letters, numbers, dots, underscores, or hyphens."
        }
    }
    return { valid: true, username: normalized }
}
