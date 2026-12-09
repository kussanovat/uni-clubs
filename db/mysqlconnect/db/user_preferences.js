import { pool } from './pool.js';

export async function createUserPreference(user_id, theme = 'light', is_email_notifications = true, is_event_reminders = true) {
    const [result] = await pool.query(`
        INSERT INTO user_preferences (user_id, theme, is_email_notifications, is_event_reminders)
        VALUES (?, ?, ?, ?)
        `, [user_id, theme, is_email_notifications, is_event_reminders])
    return result.insertId
}

export async function getUserPreferenceByUserId(user_id) {
    const [result] = await pool.query(`
        SELECT * FROM user_preferences
        WHERE user_id = ?
        `, [user_id])
    return result[0]
}

export async function updateUserPreference(user_id, theme, is_email_notifications, is_event_reminders) {
    const [result] = await pool.query(`
        UPDATE user_preferences
        SET theme = ?, is_email_notifications = ?, is_event_reminders = ?
        WHERE user_id = ?
        `, [theme, is_email_notifications, is_event_reminders, user_id])
    return result.affectedRows
}

export async function saveAppearance(user_id, theme, vision) {
    const [result] = await pool.query(`
        INSERT INTO user_preferences (user_id, theme, vision)
        VALUES (?, ?, ?) AS new_row
        ON DUPLICATE KEY UPDATE theme = new_row.theme, vision = new_row.vision
        `, [user_id, theme, vision])
    return result.affectedRows
}

