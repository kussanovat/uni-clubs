import { Category } from "./models/index.js"

export async function createCategory(name, description) {
    const row = await Category.create({ name, description })
    return row.id
}

export async function getAllCategories() {
    return Category.findAll({ order: [["id", "ASC"]], raw: true })
}

export async function getCategoryById(id) {
    return Category.findByPk(id, { raw: true })
}

export async function updateCategory(id, name, description) {
    const [affected] = await Category.update({ name, description }, { where: { id } })
    return affected
}

export async function deleteCategory(id) {
    return Category.destroy({ where: { id } })
}

