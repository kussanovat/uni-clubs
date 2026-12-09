import { createCategory, getAllCategories, 
        getCategoryById, deleteCategory, 
        updateCategory } from "../db/categories.js"
import { getClubsByCategoryId } from "../db/clubs.js"
import { requireAbility, ABILITIES } from "../middleware/permissions.js"
import express from "express"

const router = express.Router()
router.use((req, res, next) =>
    req.method === "GET" ? next() : requireAbility(ABILITIES.CLUB_MANAGE_ALL)(req, res, next))
export default router;

//=============================================================================================================================\\
//                                                  Categories Information
//=============================================================================================================================\\

router.get("/", async (req, res, next) => {
    try {
        const categories = await getAllCategories()
        res.status(200).send(categories)
    } catch (err) { next(err) }
})

router.get("/:id", async (req, res, next) => {
    try {
        const id = parseInt(req.params.id)
        if (Number.isNaN(id)) return res.status(400).send("ID should be a number")
        const category = await getCategoryById(id)
        if (!category) return res.status(404).send("Category not found")
        
        res.status(200).send(category)
    } catch (err) { next(err) }
}) 

router.post("/", async (req, res, next) => {
    try {
        const { name, description } = req.body
        if (!name || !description) return res.status(400).send("Name and description required")
        
        const category = await createCategory(name, description)
        if (!category) return res.status(500).send("Could not create category")
        
        res.status(201).send("Category is created")
    } catch (err) { next(err) }
})

router.patch("/:id", async (req, res, next) => {
    try {
        const id = parseInt(req.params.id) 
        if (Number.isNaN(id)) return res.status(400).send("ID should be a number")
        const category = await getCategoryById(id)
        if (!category) return res.status(404).send("Category not found")
        
        const updateFields = ["name", "description"]
        for (let key of updateFields) {
            if (req.body[key] !== undefined) {
                category[key] = req.body[key]
            }
        }

        if (!category.name || !category.description) {
            return res.status(400).send("Name and description required")
        }

        await updateCategory(id, category.name, category.description)
        res.status(200).send("Category is updated")
    } catch (err) { next(err) }
})

router.delete("/:id", async (req, res, next) => {
    try {
        const id = parseInt(req.params.id) 
        if (Number.isNaN(id)) return res.status(400).send("ID should be a number")
        const category = await deleteCategory(id)
        if (!category) return res.status(404).send("Category not found")
        
        res.status(200).send("Category is deleted")
    } catch (err) { next(err) }
})


//=============================================================================================================================\\
//                                                  Club Information
//=============================================================================================================================\\

router.get("/:id/clubs", async (req, res, next) => {
    try {
        const category_id = parseInt(req.params.id)
        if (Number.isNaN(category_id)) return res.status(400).send("ID should be a number")
        const clubs = await getClubsByCategoryId(category_id)
        
        res.status(200).send(clubs)
    } catch (err) { next(err) }
})


//=============================================================================================================================\\
//                                                  Error Handling
//=============================================================================================================================\\

router.use((err, req, res, next) => {
    console.error(err.stack)
    res.status(500).send("Something broke.")
})

