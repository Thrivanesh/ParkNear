import { Router } from 'express'
import { getAvailability, getParking, listAreas, listParking } from '../controllers/parkingController.js'
const router = Router()
router.get('/', listParking)
router.post('/search', listParking)
router.get('/areas', listAreas)
router.get('/:id', getParking)
router.get('/:id/availability', getAvailability)
export default router
