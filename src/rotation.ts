import { PRODUCTS, type Product } from './catalog.js'
import { CHANNELS, CampaignDraftSchema, type CampaignRecord } from './types.js'
import { validateCampaignPolicy } from './policy.js'
export const ROTATION_HOURS = [8,11,14,17,20]
export function slotFor(event: string, runId: string, now = new Date()) {
  if (event === 'push') return 'activation-v1'
  if (event === 'workflow_dispatch') return `manual-${runId}`
  const fields = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]))
  if (!ROTATION_HOURS.includes(Number(fields.hour))) return null
  return `${fields.year}-${fields.month}-${fields.day}-${fields.hour}`
}
// Owner request 2026-12-06: liquid bone meal in about 35% of automatic posts.
// 7 of every 20 slots (exactly 35%), spread evenly: slots 0,3,6,9,12,15,18 of
// each 20-slot cycle (4 days at 5 posts/day). The other 13 slots in a cycle
// carry each of the 13 other in-stock products once.
export const FEATURED_PRODUCT_ID = 'NWS_012'
export const FEATURED_SLOTS_PER_CYCLE = 7
export const ROTATION_CYCLE = 20
export function isFeaturedSlot(cursor: number) {
  return (cursor * FEATURED_SLOTS_PER_CYCLE) % ROTATION_CYCLE < FEATURED_SLOTS_PER_CYCLE
}
function featuredSlotsBefore(cursor: number) {
  let count = Math.floor(cursor / ROTATION_CYCLE) * FEATURED_SLOTS_PER_CYCLE
  for (let k = cursor - (cursor % ROTATION_CYCLE); k < cursor; k++) if (isFeaturedSlot(k)) count++
  return count
}
export function rotationProduct(cursor: number, products = PRODUCTS): Product {
  if (!Number.isInteger(cursor) || cursor < 0) throw new Error('Invalid rotation cursor')
  const eligible = products.filter(p=>p.automatic && p.inStock)
  const featured = eligible.find(p=>p.id===FEATURED_PRODUCT_ID)
  const others = eligible.filter(p=>p.id!==FEATURED_PRODUCT_ID)
  if (!eligible.length) throw new Error('No eligible catalog products')
  if (featured && (isFeaturedSlot(cursor) || !others.length)) return featured
  const otherIndex = featured ? cursor - featuredSlotsBefore(cursor) : cursor
  return others[otherIndex % others.length]
}
export function rotationDraft(product: Product, id: string, cursor: number, now: string): CampaignRecord {
  const angle = ['A closer look at','Make room in your soil-care routine for','From our North Carolina family farm'][(product.id===FEATURED_PRODUCT_ID ? featuredSlotsBefore(cursor) : cursor - featuredSlotsBefore(cursor)) % 3]
  const hook = `${angle} ${product.name}.`
  const claims = product.approvedClaims.slice(0,2)
  const callToAction = `Explore ${product.name} at natureswaysoil.com. Follow the label directions for your application.`
  const voiceover = `${hook} ${claims.join('. ')}. ${callToAction}`
  const caption = `${product.name}. ${claims.join('. ')}. Follow label directions. ${product.url}`
  const draft = CampaignDraftSchema.parse({ productId:product.id,productName:product.name,objective:'conversion',audience:product.audiences.join(', '),angle,hook,offer:'',callToAction,factualClaims:claims,prohibitedClaims:product.prohibitedClaims,videoBrief:{durationSeconds:35,voiceover,overlayText:[product.name,...claims,'Follow label directions','Nature’s Way Soil'],brollQueries:product.brollQueries},posts:CHANNELS.map(channel=>({channel,caption:channel==='twitter'?`${product.name}. ${claims[0]}. ${product.url}`:caption,headline:product.name,hashtags:['#NaturesWaySoil']})),rationale:'Owner-authorized automatic catalog rotation. Liquid bone meal is featured in about 35% of slots; all other in-stock products rotate in the rest. Copy uses reviewed catalog facts; prices and application rates are excluded.'})
  const policy = validateCampaignPolicy(draft,product)
  if (!policy.ok) throw new Error('Automatic campaign failed catalog policy')
  return {...draft,schemaVersion:1,websiteUrl:product.url,productImageUrl:product.imageUrl,asin:product.asin||'',sku:product.sku||'',id,status:'approved',createdAt:now,updatedAt:now,automatic:true}
}
