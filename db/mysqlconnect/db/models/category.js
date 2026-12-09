import { DataTypes } from "sequelize"
import { sequelize } from "../orm.js"

export const Category = sequelize.define("Category", {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(150), allowNull: false, unique: true },
    description: { type: DataTypes.TEXT, allowNull: false }
}, { tableName: "categories" })

