import { Category } from "./category.js"
import { Club } from "./club.js"

Category.hasMany(Club, { foreignKey: "category_id" })
Club.belongsTo(Category, { foreignKey: "category_id" })

export { Category, Club }

