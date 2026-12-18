import { Router } from 'express'
import { role } from '../middleware/auth.js'
import {
  activeVehicles,
  availability,
  dashboard,
  history,
  updateAvailability,
  vehicleEntry,
  vehicleExit,
} from '../controllers/attendantController.js'
const router = Router()
router.use(role('attendant'))
router.get('/dashboard', dashboard)
router.get('/availability', availability)
router.put('/availability/:parkingId', updateAvailability)
router.post('/vehicle-entry', vehicleEntry)
router.post('/vehicle-exit/:sessionId', vehicleExit)
router.get('/active-vehicles', activeVehicles)
router.get('/history', history)
export default router
