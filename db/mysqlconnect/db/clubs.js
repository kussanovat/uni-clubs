import { pool } from './pool.js';
import { Club } from "./models/index.js"

const CLUB_WITH_META_SELECT = `
    SELECT
        clubs.*,
        categories.name AS category_name,
        leader.user_id AS leader_id,
        CONCAT(leader_user.first_name, ' ', leader_user.last_name) AS leaderName,
        leader_user.profile_picture AS leaderPhoto,
        leader_user.email AS leaderEmail
    FROM clubs
    LEFT JOIN categories ON categories.id = clubs.category_id
    LEFT JOIN (
        SELECT club_id, MIN(user_id) AS user_id
        FROM club_memberships
        WHERE role = 'leader'
        GROUP BY club_id
    ) leader ON leader.club_id = clubs.id
    LEFT JOIN users leader_user ON leader_user.id = leader.user_id
`;

async function saveActivities(connection, club_id, activities) {
    await connection.query(`DELETE FROM club_activities WHERE club_id = ?`, [club_id])
    const list = Array.isArray(activities) ? activities : []
    if (list.length === 0) return
    const rows = list.map((activity, index) => [club_id, String(activity).slice(0, 255), index])
    await connection.query(`INSERT INTO club_activities (club_id, activity, sort_order) VALUES ?`, [rows])
}

async function attachActivities(club) {
    if (!club) return club
    const [rows] = await pool.query(`
        SELECT activity FROM club_activities
        WHERE club_id = ?
        ORDER BY sort_order, id
        `, [club.id])
    club.activities = rows.map((row) => row.activity)
    return club
}

export async function createClub(name, category_id, description, banner, activities) {
    const connection = await pool.getConnection()
    try {
        await connection.beginTransaction()
        const [result] = await connection.query(`
            INSERT INTO clubs (name, category_id, description, banner)
            VALUES (?, ?, ?, ?)
            `, [name, category_id, description, banner])
        await saveActivities(connection, result.insertId, activities)
        await connection.commit()
        return result.insertId
    } catch (err) {
        await connection.rollback()
        throw err
    } finally {
        connection.release()
    }
}

export async function getClubById(id) {
    const [result] = await pool.query(`
        ${CLUB_WITH_META_SELECT}
        WHERE clubs.id = ?
        `, [id])
    return attachActivities(result[0])
}

export async function getClubByName(name) {
    const [result] = await pool.query(`
        ${CLUB_WITH_META_SELECT}
        WHERE clubs.name = ?
        `, [name])
    return attachActivities(result[0])
}

export async function updateClubInfo(id, name, category_id, description, banner, activities) {
    const connection = await pool.getConnection()
    try {
        await connection.beginTransaction()
        const [result] = await connection.query(`
            UPDATE clubs
            SET name = ?, category_id = ?, description = ?, banner = ?
            WHERE id = ?
            `, [name, category_id, description, banner, id])
        await saveActivities(connection, id, activities)
        await connection.commit()
        return result.affectedRows
    } catch (err) {
        await connection.rollback()
        throw err
    } finally {
        connection.release()
    }
}

export async function getAllClubs() {
    const [result] = await pool.query(`${CLUB_WITH_META_SELECT} ORDER BY clubs.name`)
    return result
}

export async function clubNameTakenByOther(name, excludeClubId) {
    const [result] = await pool.query(`
        SELECT 1 FROM clubs
        WHERE LOWER(name) = LOWER(?) AND id <> ?
        LIMIT 1
        `, [name, excludeClubId])
    return result.length > 0
}

export async function getClubsByCategoryId(category_id) {
    return Club.findAll({
        where: { category_id },
        attributes: ["id", "name", "category_id", "description", "banner"],
        raw: true
    })
}

export async function deleteClub(id) {
    const [result] = await pool.query(`
        DELETE FROM clubs
        WHERE id = ?
        `, [id])
    return result.affectedRows
}
