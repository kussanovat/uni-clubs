import { pool } from './pool.js';
import { getCategoryById } from './categories.js';

export const DEFAULT_CLUB_BANNER = '/images/logo/placeholder-club.png';

export async function clubNameTaken(name) {
    const [result] = await pool.query(`
        SELECT id FROM clubs
        WHERE name = ?
        `, [name])
    return result.length > 0
}

export async function pendingApplicationExists(name) {
    const [result] = await pool.query(`
        SELECT id FROM club_applications
        WHERE proposed_name = ? AND status = 'pending'
        `, [name])
    return result.length > 0
}

export async function categoryExists(id) {
    const category = await getCategoryById(id)
    return Boolean(category)
}

export async function findUserIdByEmail(email) {
    const [result] = await pool.query(`
        SELECT id FROM users
        WHERE email = ?
        `, [email])
    return result[0]?.id ?? null
}

// One transaction: if the notification fails, the application is not saved either.
export async function createApplication(fields) {
    const { applicantId, applicantName, clubName, categoryId, banner,
            vicePresidentId, purpose, activities } = fields

    const connection = await pool.getConnection()
    try {
        await connection.beginTransaction()

        const [result] = await connection.query(`
            INSERT INTO club_applications
                (applicant_id, proposed_name, category_id, banner,
                 vice_president_id, purpose, activities, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
            `, [applicantId, clubName, categoryId, banner, vicePresidentId, purpose, activities])

        // One notification for every admin.
        await connection.query(`
            INSERT INTO notifications (user_id, title, message, type)
            SELECT id, 'New club application', ?, 'new request'
            FROM users
            WHERE site_role = 'admin'
            `, [`${applicantName} applied to start ${clubName}.`])

        await connection.commit()
        return result.insertId
    } catch (err) {
        await connection.rollback()
        throw err
    } finally {
        connection.release()
    }
}

export async function getPendingApplications() {
    const [result] = await pool.query(`
        SELECT
            ca.id,
            ca.applicant_id,
            ca.proposed_name,
            ca.category_id,
            ca.banner,
            ca.vice_president_id,
            ca.purpose,
            ca.activities,
            ca.status,
            ca.created_at,
            c.name AS category_name,
            CONCAT(a.first_name, ' ', a.last_name) AS applicant_name,
            a.email AS applicant_email,
            CONCAT(vp.first_name, ' ', vp.last_name) AS vice_president_name,
            vp.email AS vice_president_email
        FROM club_applications ca
        JOIN users a ON a.id = ca.applicant_id
        JOIN categories c ON c.id = ca.category_id
        LEFT JOIN users vp ON vp.id = ca.vice_president_id
        WHERE ca.status = 'pending'
        ORDER BY ca.created_at DESC, ca.id DESC
        `)
    return result
}

export async function approveApplication(applicationId, reviewerId) {
    const connection = await pool.getConnection()
    try {
        await connection.beginTransaction()

        const [rows] = await connection.query(`
            SELECT * FROM club_applications
            WHERE id = ?
            FOR UPDATE
            `, [applicationId])
        const app = rows[0]
        if (!app) {
            await connection.rollback()
            return { status: 404, error: 'Application not found.' }
        }
        if (app.status !== 'pending') {
            await connection.rollback()
            return { status: 409, error: 'Application was already reviewed.' }
        }

        let clubId
        try {
            const [clubResult] = await connection.query(`
                INSERT INTO clubs (name, category_id, description, banner)
                VALUES (?, ?, ?, ?)
                `, [app.proposed_name, app.category_id, app.purpose, app.banner || DEFAULT_CLUB_BANNER])
                clubId = clubResult.insertId
        } catch (err) {
            if (err.code === 'ER_DUP_ENTRY') {
                await connection.rollback()
                return { status: 409, error: 'A club with this name already exists.' }
            }
            throw err
        }

        const activityList = String(app.activities || "")
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean)
            .slice(0, 20)
        if (activityList.length > 0) {
            const rows = activityList.map((activity, index) => [clubId, activity.slice(0, 255), index])
            await connection.query(`
                INSERT INTO club_activities (club_id, activity, sort_order)
                VALUES ?
                `, [rows])
        }

        await connection.query(`
            INSERT INTO club_memberships (club_id, user_id, role)
            VALUES (?, ?, 'leader')
            ON DUPLICATE KEY UPDATE role = 'leader'
            `, [clubId, app.applicant_id])

        if (app.vice_president_id) {
            await connection.query(`
                INSERT IGNORE INTO club_memberships (club_id, user_id, role)
                VALUES (?, ?, 'assistant')
                `, [clubId, app.vice_president_id])
        }

        await connection.query(`
            UPDATE club_applications
            SET status = 'approved', reviewed_by = ?, reviewed_at = NOW(), approved_club_id = ?
            WHERE id = ?
            `, [reviewerId, clubId, applicationId])

        await connection.query(`
            INSERT INTO notifications (user_id, title, message, type)
            VALUES (?, 'Club application approved', ?, 'request update')
            `, [app.applicant_id, `Your club, ${app.proposed_name}, was successfully created and approved by the administrator!`])

        await connection.commit()
        return {
            status: 200,
            clubId,
            message: `${app.proposed_name} has been approved and added to the clubs list.`
        }
    } catch (err) {
        await connection.rollback()
        throw err
    } finally {
        connection.release()
    }
}

export async function declineApplication(applicationId, reviewerId, reason = null) {
    const connection = await pool.getConnection()
    try {
        await connection.beginTransaction()

        const [rows] = await connection.query(`
            SELECT * FROM club_applications
            WHERE id = ?
            FOR UPDATE
            `, [applicationId])
        const app = rows[0]
        if (!app) {
            await connection.rollback()
            return { status: 404, error: 'Application not found.' }
        }
        if (app.status !== 'pending') {
            await connection.rollback()
            return { status: 409, error: 'Application was already reviewed.' }
        }

        await connection.query(`
            UPDATE club_applications
            SET status = 'rejected', reviewed_by = ?, reviewed_at = NOW(), rejection_reason = ?
            WHERE id = ?
            `, [reviewerId, reason, applicationId])

        await connection.query(`
            INSERT INTO notifications (user_id, title, message, type)
            VALUES (?, 'Club application declined', ?, 'request update')
            `, [app.applicant_id, `Your application for ${app.proposed_name} was declined.`])

        await connection.commit()
        return {
            status: 200,
            message: `${app.proposed_name} application was declined.`
        }
    } catch (err) {
        await connection.rollback()
        throw err
    } finally {
        connection.release()
    }
}
