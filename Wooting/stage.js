import './reader.js'
export const inspectPage=globalThis.readShipment
import {order} from './order.js'
export {order}
export const initial = 'Shipment to our warehouse'
export const key = s => s.toLowerCase().replace(/[.!…]+$/,'').replace(/\s+/g,' ').trim()

export function resolveStage(rows) {
  if(!Array.isArray(rows) || rows.length!==1) return null
  const text=rows[0]?.text
  return typeof text==='string' && text.trim() && text.length<=160 ? {text:text.trim()} : null
}

export function deliveryKey(value){
  return key(value).replace(/\s*[-–—−]\s*/g,'-').replace(/,/g,'')
}
