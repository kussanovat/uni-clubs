import { DataTypes } from "sequelize"
import { sequelize } from "../orm.js"

export const Club = sequelize.define("Club", {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(150), allowNull: false, unique: true },
    category_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: false },
    banner: { type: DataTypes.STRING(255) }
}, { tableName: "clubs" })

