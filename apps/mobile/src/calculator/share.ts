import { File, Paths } from 'expo-file-system'
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'

/** Opens the share sheet with a CSV file. */
export const shareCsv = async (fileName: string, csv: string): Promise<void> => {
  const file = new File(Paths.cache, `${fileName}.csv`)
  file.create({ overwrite: true })
  // Excel needs this character to read the file as UTF-8.
  await file.write(`\uFEFF${csv}`)
  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
  })
}

export const sharePdf = async (fileName: string, html: string): Promise<void> => {
  const { uri } = await Print.printToFileAsync({ html })
  const file = new File(Paths.cache, `${fileName}.pdf`)
  if (file.exists) file.delete()
  await new File(uri).move(file)
  await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' })
}
