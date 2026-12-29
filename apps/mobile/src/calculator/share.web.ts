export const shareCsv = (fileName: string, csv: string): Promise<void> => {
  // Excel needs this character to read the file as UTF-8.
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${fileName}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return Promise.resolve()
}

/** Opens the print dialog, which can save a PDF. */
export const sharePdf = (_fileName: string, html: string): Promise<void> => {
  const frame = document.createElement('iframe')
  frame.title = 'Print'
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0'
  frame.srcdoc = html
  frame.onload = () => {
    frame.contentWindow?.addEventListener('afterprint', () => frame.remove())
    frame.contentWindow?.print()
  }
  document.body.append(frame)
  return Promise.resolve()
}
