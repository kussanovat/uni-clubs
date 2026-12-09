import { pool } from './pool.js';
import { resolveUserAuthContext } from '../middleware/permissions.js';
import bcrypt from 'bcrypt';

export async function createUser(username, first_name, last_name, email, password, site_role = 'user') {
    const password_hash = await bcrypt.hash(password, 12);
    const [result] = await pool.query(`
        INSERT INTO users (username, first_name, last_name, site_role, email, password_hash)
        VALUES (?, ?, ?, ?, ?, ?)
        `, [username, first_name, last_name, site_role, email, password_hash])
    return result.insertId
}

export async function getAllUsers() {
    const [result] = await pool.query(`
        SELECT id, username, first_name, last_name, site_role, email, profile_picture FROM users
        `)
    return result
}

export async function getUserById(id) {
    const [result] = await pool.query(`
        SELECT id, username, first_name, last_name, site_role, email, profile_picture FROM users
        WHERE id = ?
        `, [id])
    return result[0]
}

export async function getUserByEmail(email) {
    const [result] = await pool.query(`
        SELECT id, username, first_name, last_name, site_role, email, password_hash, profile_picture FROM users
        WHERE LOWER(email) = LOWER(?)
        `, [email])
    return result[0]
}

export async function getUserByUsername(username) {
    const [result] = await pool.query(`
        SELECT id, username, email FROM users
        WHERE LOWER(username) = LOWER(?)
        `, [username])
    return result[0]
}

export async function getUserAuthById(id) {
    const [result] = await pool.query(`
        SELECT id, username, email, password_hash FROM users
        WHERE id = ?
        `, [id])
    return result[0]
}

export async function getUserWithClubs(id) {
    const user = await getUserById(id)
    if (!user) return undefined

    const [clubs] = await pool.query(`
        SELECT
            clubs.id,
            clubs.name,
            clubs.banner,
            categories.name AS category_name,
            club_memberships.role
        FROM club_memberships
        JOIN clubs ON clubs.id = club_memberships.club_id
        LEFT JOIN categories ON categories.id = clubs.category_id
        WHERE club_memberships.user_id = ?
        `, [id])

    user.name = user.first_name + " " + user.last_name
    user.clubs = clubs

    return resolveUserAuthContext(user)
}

export async function updateUserInfo(id, username, first_name, last_name, email) {
    const [result] = await pool.query(`
        UPDATE users
        SET username = ?, first_name = ?, last_name = ?, email = ?
        WHERE id = ?
        `, [username, first_name, last_name, email, id])
    return result.affectedRows
}

export async function updateUserPassword(id, password) {
    password = await bcrypt.hash(password, 12);
    const [result] = await pool.query(`
        UPDATE users
        SET password_hash = ?
        WHERE id = ?
        `, [password, id])
    return result.affectedRows
}

export async function updateUserProfilePicture(id, profile_picture) {
    const [result] = await pool.query(`
        UPDATE users
        SET profile_picture = ?
        WHERE id = ?
        `, [profile_picture, id])
    return result.affectedRows
}

export async function deleteUser(id) {
    const [result] = await pool.query(`
        DELETE FROM users
        WHERE id = ?
        `, [id])
    return result.affectedRows
}

