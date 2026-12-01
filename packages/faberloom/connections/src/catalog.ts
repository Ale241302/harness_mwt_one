/**
 * The exportable resource catalog (W2.1): every resource that could travel
 * between spaces carries a class, a reviewed projection, and a discovery
 * descriptor published to one audience. Discovery never reads the origin
 * title: a requester only sees the alias the owner published, and a resource
 * it cannot discover is indistinguishable from one that does not exist.
 * @module @deepseek-ai/dsh-faberloom-connections/src/catalog
 */

/** Data class of one exportable resource, from least to most restricted. */
export type CatalogDataClass = 'N0' | 'N1' | 'N2' | 'N3' | 'N4'

/** Why a resource may not be exported or discovered. */
export type CatalogBlockReason =
  | 'UNCLASSIFIED'
  | 'UNREVIEWED'
  | 'MIXED'
  | 'INHERITED'
  | 'CEO_ONLY'
  | 'N4'
  | 'NO_PROJECTION'
  | 'NO_DESCRIPTOR'

/**
 * The descriptor the owner publishes for one audience. It carries no internal
 * title: `alias` and `purpose` are all a requester may read before a connection.
 */
export interface CatalogDescriptor {
  /** Alias the owner approved for this audience. */
  readonly alias: string
  /** Purpose the owner approved for this audience. */
  readonly purpose: string
  /** Audiences that may discover the descriptor. */
  readonly audiences: readonly string[]
}

/** One exportable resource as the origin stores it. */
export interface CatalogResource {
  /** Owning identity the catalog belongs to. */
  readonly ownerId: string
  /** Stable resource id in the origin. */
  readonly id: string
  /** Resource version, as the origin names it. */
  readonly version: string
  /** Where the resource came from. */
  readonly provenance: string
  /** Company the resource belongs to. */
  readonly companyId: string
  /** Distributor the resource is restricted to, when any. */
  readonly distributorId: string | null
  /** Brand the resource belongs to, when any. */
  readonly brandId: string | null
  /** Origin space the resource lives in. */
  readonly spaceId: string
  /** Audiences the owner allows the resource to name. */
  readonly audiences: readonly string[]
  /** Data class, or null when the owner never classified it. */
  readonly dataClass: CatalogDataClass | null
  /** Whether the resource is CEO-ONLY. */
  readonly ceoOnly: boolean
  /** Whether the resource mixes data the owner never separated. */
  readonly mixed: boolean
  /** Whether the resource was inherited and never reviewed by its owner. */
  readonly inherited: boolean
  /** Whether the owner reviewed the classification and projection. */
  readonly reviewed: boolean
  /** Fields the owner approved for export; the maximum any connection may name. */
  readonly exportableFields: readonly string[]
  /** Published discovery descriptor, or null when none exists. */
  readonly descriptor: CatalogDescriptor | null
  /** Monotonic catalog revision for this resource. */
  readonly revision: number
  /** First registration instant, ISO-8601. */
  readonly createdAt: string
  /** Last update instant, ISO-8601. */
  readonly updatedAt: string
}

/** Create or replace input for one catalog resource. */
export interface CatalogResourceInput {
  /** Stable resource id in the origin. */
  readonly id: string
  /** Resource version, as the origin names it. */
  readonly version: string
  /** Where the resource came from. */
  readonly provenance: string
  /** Company the resource belongs to. */
  readonly companyId: string
  /** Distributor the resource is restricted to, when any. */
  readonly distributorId?: string | null
  /** Brand the resource belongs to, when any. */
  readonly brandId?: string | null
  /** Origin space the resource lives in. */
  readonly spaceId: string
  /** Audiences the owner allows the resource to name. */
  readonly audiences?: readonly string[]
  /** Data class, or null when the owner never classified it. */
  readonly dataClass?: CatalogDataClass | null
  /** Whether the resource is CEO-ONLY. */
  readonly ceoOnly?: boolean
  /** Whether the resource mixes data the owner never separated. */
  readonly mixed?: boolean
  /** Whether the resource was inherited and never reviewed by its owner. */
  readonly inherited?: boolean
  /** Whether the owner reviewed the classification and projection. */
  readonly reviewed?: boolean
  /** Fields the owner approved for export. */
  readonly exportableFields?: readonly string[]
  /** Published discovery descriptor, or null when none exists. */
  readonly descriptor?: CatalogDescriptor | null
}

/** The identity asking for the catalog, fixed by the server. */
export interface CatalogRequester {
  /** Owning identity of the product installation. */
  readonly ownerId: string
  /** Authenticated actor asking. */
  readonly actorId: string
  /** Company the actor acts for. */
  readonly companyId: string
  /** Distributor the actor acts for, when any. */
  readonly distributorId?: string | null
  /** Audiences the actor may see. */
  readonly audiences: readonly string[]
  /** Space the token confines this call to, when any. */
  readonly spaceId?: string
}

/** One discoverable catalog row, with no origin title and no hidden metadata. */
export interface CatalogItem {
  /** Stable resource id. */
  readonly id: string
  /** Resource version. */
  readonly version: string
  /** Company the resource belongs to. */
  readonly companyId: string
  /** Distributor the resource is restricted to, when any. */
  readonly distributorId: string | null
  /** Brand the resource belongs to, when any. */
  readonly brandId: string | null
  /** Alias the owner published for this audience. */
  readonly alias: string
  /** Purpose the owner published for this audience. */
  readonly purpose: string
  /** Data class the requester may see. */
  readonly dataClass: CatalogDataClass
  /** Fields the requester may name; the exportable projection, filtered. */
  readonly fields: readonly string[]
}

/** One page of the catalog: items plus the count of what the requester may see. */
export interface CatalogPage {
  /** Discoverable items only. */
  readonly items: readonly CatalogItem[]
  /** Number of items in `items`; never the number of stored resources. */
  readonly total: number
}

/** Brands whose commercial terms never cross between each other. */
const BRAND_PAIR = new Set(['marluvas', 'tecmater'])

/** Field names that carry prices, costs, margins, discounts, or commercial conditions. */
const COMMERCIAL_FIELD = /(price|precio|cost|costo|margin|margen|discount|descuento|commercial|comercial|tarifa)/

/** Normalize one brand or company id for comparison. */
function normalize(value: string | null): string {
  return (value ?? '').trim().toLowerCase()
}

/** Whether a field names a commercial term. */
function isCommercialField(field: string): boolean {
  return COMMERCIAL_FIELD.test(normalize(field).replace(/[^a-z]/g, ''))
}

/** Whether one identity names a brand in the protected pair. */
function pairMember(value: string | null): boolean {
  return BRAND_PAIR.has(normalize(value))
}

/**
 * Whether a resource and a requester are on opposite sides of the Marluvas and
 * Tecmater pair. Either the company or the brand may name the side; an unknown
 * brand never hides a company that is already in the pair.
 * @param resource - the stored resource.
 * @param requester - the actor fixed by the server.
 * @returns whether commercial terms must be removed.
 */
function crossesBrandPair(resource: CatalogResource, requester: CatalogRequester): boolean {
  const originSides = [normalize(resource.companyId), normalize(resource.brandId)]
  const destinationSides = [normalize(requester.companyId)]
  const originPair = originSides.find(pairMember)
  const destinationPair = destinationSides.find(pairMember)
  if (originPair === undefined || destinationPair === undefined) return false
  return originPair !== destinationPair
}

/**
 * Whether a resource may be named by any connection at all. The classification
 * is never inferred optimistically: an unclassified, unreviewed, mixed, or
 * inherited resource stays home until its owner reviews it.
 * @param input - the resource fields the origin declared.
 * @returns whether it is exportable and, when not, the stable reasons.
 */
export function classifyResource(input: CatalogResourceInput): {
  readonly exportable: boolean
  readonly blockingReasons: readonly CatalogBlockReason[]
} {
  const reasons: CatalogBlockReason[] = []
  if (input.dataClass === undefined || input.dataClass === null) reasons.push('UNCLASSIFIED')
  if (input.reviewed !== true) reasons.push('UNREVIEWED')
  if (input.mixed === true) reasons.push('MIXED')
  if (input.inherited === true) reasons.push('INHERITED')
  if (input.ceoOnly === true) reasons.push('CEO_ONLY')
  if (input.dataClass === 'N4') reasons.push('N4')
  if ((input.exportableFields ?? []).length === 0) reasons.push('NO_PROJECTION')
  if (input.descriptor === undefined || input.descriptor === null) reasons.push('NO_DESCRIPTOR')
  // A descriptor is required for discovery, not for export. The projection and
  // the class decide exportability; discovery is a second gate.
  const exportable = !reasons.some(reason => reason !== 'NO_DESCRIPTOR')
  return { exportable, blockingReasons: reasons }
}

/**
 * Whether one requester may discover one resource. Discovery requires an
 * exportable resource, a descriptor published to an audience the requester
 * holds, and a class the requester's company and distributor may see.
 * @param resource - the stored resource.
 * @param requester - the actor fixed by the server.
 * @returns whether the requester may see the descriptor.
 */
export function isDiscoverable(resource: CatalogResource, requester: CatalogRequester): boolean {
  if (!classifyResource(resource).exportable) return false
  if (resource.descriptor === null) return false
  // A token confined to one Space never reads another Space's catalog. Cross-
  // Space discovery is the F34 request flow, not a side effect of this read.
  if (requester.spaceId !== undefined && resource.spaceId !== requester.spaceId) return false
  // The resource's own audience list bounds the descriptor: a published alias
  // cannot widen the audiences the owner allowed the resource to name.
  const resourceAudiences = resource.audiences.map(audience => audience.trim().toLowerCase())
  const descriptorAudiences = resource.descriptor.audiences
    .map(audience => audience.trim().toLowerCase())
    .filter(audience => resourceAudiences.includes(audience))
  const requesterAudiences = requester.audiences.map(audience => audience.trim().toLowerCase())
  if (!descriptorAudiences.some(audience => requesterAudiences.includes(audience))) return false
  // The owner sees its own catalog; another actor needs an explicit grant,
  // which the service checks before calling this function.
  const sameCompany = normalize(resource.companyId) === normalize(requester.companyId)
  if (!sameCompany && resource.dataClass === 'N3') return false
  if (resource.dataClass === 'N3') {
    const origin = normalize(resource.distributorId)
    const destination = normalize(requester.distributorId ?? null)
    if (origin.length === 0 || origin !== destination) return false
  }
  return true
}

/**
 * The fields one requester may name from one resource. Exclusion rules beat any
 * approval: CEO-ONLY and N4 never export, N3 never crosses distributors, and
 * Marluvas and Tecmater never exchange prices, costs, margins, or commercial
 * conditions.
 * @param resource - the stored resource.
 * @param requester - the actor fixed by the server.
 * @returns the intersection of the approved projection and the exclusions.
 */
export function projectableFields(resource: CatalogResource, requester: CatalogRequester): readonly string[] {
  if (!classifyResource(resource).exportable) return []
  if (resource.dataClass === 'N3') {
    const origin = normalize(resource.distributorId)
    const destination = normalize(requester.distributorId ?? null)
    if (origin.length === 0 || origin !== destination) return []
  }
  const crossBrand = crossesBrandPair(resource, requester)
  return resource.exportableFields.filter(field => !(crossBrand && isCommercialField(field)))
}

/**
 * Build the row a requester sees, or null when it may not discover the
 * resource. The row carries no origin title, no fields outside the projection,
 * and no counts of anything hidden.
 * @param resource - the stored resource.
 * @param requester - the actor fixed by the server.
 * @returns the discoverable item, or null.
 */
export function catalogItem(resource: CatalogResource, requester: CatalogRequester): CatalogItem | null {
  if (!isDiscoverable(resource, requester)) return null
  const descriptor = resource.descriptor
  const dataClass = resource.dataClass
  if (descriptor === null || dataClass === null) return null
  return {
    id: resource.id,
    version: resource.version,
    companyId: resource.companyId,
    distributorId: resource.distributorId,
    brandId: resource.brandId,
    alias: descriptor.alias,
    purpose: descriptor.purpose,
    dataClass,
    fields: projectableFields(resource, requester),
  }
}

/**
 * Filter a whole catalog for one requester. The total is the number of visible
 * items, so a hidden resource changes neither the list nor its count.
 * @param resources - every stored resource.
 * @param requester - the actor fixed by the server.
 * @returns the discoverable page.
 */
export function catalogPage(resources: readonly CatalogResource[], requester: CatalogRequester): CatalogPage {
  const items: CatalogItem[] = []
  for (const resource of resources) {
    if (resource.ownerId !== requester.ownerId) continue
    const item = catalogItem(resource, requester)
    if (item !== null) items.push(item)
  }
  items.sort((left, right) => left.id.localeCompare(right.id) || left.version.localeCompare(right.version))
  return { items, total: items.length }
}
