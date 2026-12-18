import { z } from 'zod'
export const fail = (status, message) => {
  throw Object.assign(Error(message), { status, publicMessage: message })
}
export const id = z
  .union([
    z
      .string()
      .regex(/^[1-9]\d*$/)
      .transform(Number),
    z.number(),
  ])
  .pipe(z.number().int().positive())
export const str = (max = 120, min = 1) => z.string().trim().min(min).max(max)
export const count = z.number().int().min(0).max(100000)
export const vehicle = z.enum(['Two Wheeler', 'Four Wheeler'])
export const reportReasons = [
  'Parking is full',
  'Location is incorrect',
  'Parking is restricted',
  'Photograph is incorrect',
  'Parking is inaccessible',
]
export const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
