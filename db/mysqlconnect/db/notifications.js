import { pool } from './pool.js';

export async function createNotification(user_id, title, message, type, event_id = null) {
    const [result] = await pool.query(`
        INSERT INTO notifications (user_id, title, message, type, event_id)
        VALUES (?, ?, ?, ?, ?)
        `, [user_id, title, message, type, event_id])
    return result.insertId
}

export async function getNotificationsByUser(user_id) {
    const [result] = await pool.query(`
        SELECT * FROM notifications
        WHERE user_id = ?
        ORDER BY created_at DESC, id DESC
        `, [user_id])
    return result
}

export async function getUnreadNotificationCount(user_id) {
    const [result] = await pool.query(`
        SELECT COUNT(*) AS unread_count FROM notifications
        WHERE user_id = ? AND is_read = false
        `, [user_id])
    return Number(result[0]?.unread_count ?? 0)
}

export async function readNotification(id) {
    const [result] = await pool.query(`
        UPDATE notifications
        SET is_read = true
        WHERE id = ?
        `, [id])
    return result.affectedRows
}

export async function readAllNotifications(user_id) {
    const [result] = await pool.query(`
        UPDATE notifications
        SET is_read = true
        WHERE user_id = ?
        `, [user_id])
    return result.affectedRows
}

export async function deleteReadNotifications(user_id) {
    const [result] = await pool.query(`
        DELETE FROM notifications
        WHERE user_id = ? AND is_read = true
        `, [user_id])
    return result.affectedRows
}

