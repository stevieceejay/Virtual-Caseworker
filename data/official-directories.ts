// Curated official public entry points; the reviewer must open the live page.
// These links cannot authenticate a participant's uploaded record.
export const officialDirectories = [
  { id: 'la-court-officers', label: 'LA Superior Court judicial officers', url: 'https://www.lacourt.ca.gov/judicialofficers/ui/' },
  { id: 'la-courthouses', label: 'LA Superior Court courthouses', url: 'https://www.lacourt.ca.gov/courthouse/info/directory/index.aspx' },
  { id: 'la-probation', label: 'LA County Probation offices', url: 'https://probation.lacounty.gov/' },
  { id: 'cdcr-southern-parole', label: 'CDCR Southern Region parole offices', url: 'https://www.cdcr.ca.gov/parole/southern-region-directory/' },
] as const;
