/**
 * @template {{ url: string }} Lead
 * @param {ReadonlyArray<{ category: string, url: string }>} records
 * @param {readonly Lead[]} leads
 * @returns {Lead[]}
 */
export function unlistedSourceLeads(records, leads) {
  const urls = new Set(records.filter(record => record.category === 'sources').map(record => record.url));
  return leads.filter(lead => !urls.has(lead.url));
}
