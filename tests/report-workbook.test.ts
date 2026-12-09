import test from 'node:test'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'
import { formatSelectedTimestampRange, prepareReportFiles } from '../app/utils/csvExport.ts'

test('formatSelectedTimestampRange memformat rentang tanggal WIB dengan benar', () => {
  assert.equal(
    formatSelectedTimestampRange({
      filterStartDate: '2026-12-01',
      filterEndDate: '2026-12-09'
    }),
    '01/12/2026 00:00:00 WIB s/d 09/12/2026 23:59:59 WIB'
  )

  assert.equal(
    formatSelectedTimestampRange({
      filterStartDate: '2026-12-01',
      filterEndDate: ''
    }),
    '01/12/2026 00:00:00 WIB s/d Sekarang'
  )

  assert.equal(
    formatSelectedTimestampRange({
      filterStartDate: '',
      filterEndDate: '2026-12-09'
    }),
    'Awal s/d 09/12/2026 23:59:59 WIB'
  )

  assert.equal(
    formatSelectedTimestampRange({
      filterStartDate: '',
      filterEndDate: '',
      minTimestamp: new Date('2026-12-01T01:02:03Z'),
      maxTimestamp: new Date('2026-12-09T10:11:12Z')
    }),
    'Semua periode (01/12/2026 08:02:03 WIB s/d 09/12/2026 17:11:12 WIB)'
  )

  assert.equal(
    formatSelectedTimestampRange({
      filterStartDate: '',
      filterEndDate: '',
      minTimestamp: null,
      maxTimestamp: null
    }),
    'Semua periode'
  )
})

test('prepareReportFiles menampilkan rentang timestamp pilihan admin di atas tabel Excel sementara CSV tetap tabular', async () => {
  const rows = [
    {
      createdAt: '2026-12-05T03:00:00.000Z',
      orderCode: 'ORD-001',
      totalAmount: 250000
    }
  ]

  const files = await prepareReportFiles({
    filenamePrefix: 'pesanan_rekap',
    reportTitle: 'Laporan Rekap Pesanan',
    rows,
    minTimestamp: new Date('2026-12-05T03:00:00.000Z'),
    maxTimestamp: new Date('2026-12-05T03:00:00.000Z'),
    filterStartDate: '2026-12-01',
    filterEndDate: '2026-12-09',
    exportedAt: new Date('2026-12-09T10:30:00.000Z'),
    summaryItems: [{ label: 'Total Nilai (IDR)', value: 250000 }],
    columns: [
      { header: 'Waktu Pembuatan (WIB)', kind: 'datetime', key: 'createdAt' },
      { header: 'Kode Pesanan', kind: 'identifier', key: 'orderCode' },
      { header: 'Total (IDR)', kind: 'number', key: 'totalAmount' }
    ]
  })

  const csvFile = files.find(f => f.format === 'CSV')
  const xlsxFile = files.find(f => f.format === 'XLSX')
  assert.ok(csvFile, 'CSV file harus dihasilkan')
  assert.ok(xlsxFile, 'XLSX file harus dihasilkan')

  const csvText = Buffer.from(await csvFile.blob.arrayBuffer()).toString('utf8')
  assert.ok(csvText.startsWith('\uFEFF"Timestamp (WIB)"'), 'CSV harus langsung dimulai dengan header tabel')

  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(Buffer.from(await xlsxFile.blob.arrayBuffer()))

  const dataSheet = workbook.getWorksheet('Data')
  assert.ok(dataSheet, 'Worksheet Data harus ada')
  assert.equal(dataSheet.getRow(1).getCell(1).value, 'Laporan Rekap Pesanan')
  assert.equal(
    dataSheet.getRow(2).getCell(1).value,
    'Rentang Timestamp Dipilih (WIB): 01/12/2026 00:00:00 WIB s/d 09/12/2026 23:59:59 WIB'
  )
  const spacerValues = dataSheet.getRow(3).values
  const nonEmptySpacer = Array.isArray(spacerValues)
    ? spacerValues.filter(v => v !== undefined && v !== null && v !== '')
    : Object.values(spacerValues).filter(v => v !== undefined && v !== null && v !== '')
  assert.equal(nonEmptySpacer.length, 0)
  assert.equal(dataSheet.getRow(4).getCell(1).value, 'Timestamp (WIB)')
  assert.equal(dataSheet.getRow(4).getCell(2).value, 'No')
  assert.equal(dataSheet.getRow(5).getCell(2).value, 1)
  assert.equal(dataSheet.views[0]?.ySplit, 4)

  const autoFilterFromRow = typeof dataSheet.autoFilter === 'object' && dataSheet.autoFilter !== null && 'from' in dataSheet.autoFilter && typeof dataSheet.autoFilter.from === 'object'
    ? dataSheet.autoFilter.from.row
    : typeof dataSheet.autoFilter === 'string'
      ? Number(dataSheet.autoFilter.match(/^[A-Z]+(\d+):/)?.[1])
      : undefined
  assert.equal(autoFilterFromRow, 4)

  const summarySheet = workbook.getWorksheet('Ringkasan')
  assert.ok(summarySheet, 'Worksheet Ringkasan harus ada')
  assert.equal(summarySheet.getRow(1).getCell(1).value, 'Laporan Rekap Pesanan')
  assert.equal(
    summarySheet.getRow(2).getCell(1).value,
    'Rentang Timestamp Dipilih (WIB): 01/12/2026 00:00:00 WIB s/d 09/12/2026 23:59:59 WIB'
  )
  assert.equal(summarySheet.getRow(4).getCell(1).value, 'Keterangan')
  assert.equal(summarySheet.views[0]?.ySplit, 4)
})
