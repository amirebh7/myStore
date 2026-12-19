/**
 * فصل ۸ — مولد واقعی فایل Excel راست‌به‌چپ (SpreadsheetML RTL) با محافظت در برابر تزریق فرمول
 * پشتیبانی کامل از فونت فارسی، جهت برگه راست‌به‌چپ (RightToLeft) و ستون‌های عددی در Excel و LibreOffice
 */

export interface ExcelColumnSpec {
  headerFa: string;
  key: string;
  widthPx?: number;
  type?: 'String' | 'Number';
}

const FORMULA_PREFIX_RE = /^[\s\u0000-\u001f]*[=+\-@\t\r\n]/;

/**
 * خنثی‌سازی کاراکترهای فرمول‌ساز برای جلوگیری از اجرای ناخواسته فرمول در اکسل
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const raw = String(value);
  if (FORMULA_PREFIX_RE.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildRtlExcelXml(params: {
  sheetNameFa: string;
  reportTitleFa: string;
  jalaliRangeFa: string;
  columns: ExcelColumnSpec[];
  rows: Array<Record<string, string | number | null | undefined>>;
}): string {
  const safeSheetName = escapeXml(
    params.sheetNameFa.replace(/[\\/*?:[\]]/g, '').slice(0, 31) || 'گزارش'
  );
  const safeTitle = escapeXml(sanitizeSpreadsheetCell(params.reportTitleFa));
  const safeRange = escapeXml(sanitizeSpreadsheetCell(params.jalaliRangeFa));

  const colDefs = params.columns
    .map(
      (c) =>
        `<Column ss:AutoFitWidth="0" ss:Width="${Math.max(80, Math.min(340, c.widthPx ?? 140))}"/>`
    )
    .join('');

  const headerCells = params.columns
    .map(
      (c) =>
        `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(
          sanitizeSpreadsheetCell(c.headerFa)
        )}</Data></Cell>`
    )
    .join('');

  const bodyRowsXml = params.rows
    .map((row) => {
      const cells = params.columns
        .map((col) => {
          const val = row[col.key];
          if (col.type === 'Number' && typeof val === 'number' && Number.isFinite(val)) {
            return `<Cell ss:StyleID="NumCell"><Data ss:Type="Number">${val}</Data></Cell>`;
          }
          const safeText = escapeXml(sanitizeSpreadsheetCell(val));
          return `<Cell ss:StyleID="TextCell"><Data ss:Type="String">${safeText}</Data></Cell>`;
        })
        .join('');
      return `<Row ss:Height="22">${cells}</Row>`;
    })
    .join('\n');

  const mergeAcross = Math.max(0, params.columns.length - 1);

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Font ss:FontName="Tahoma" ss:Size="10" ss:Color="#0F172A"/>
  </Style>
  <Style ss:ID="Title">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Font ss:FontName="Tahoma" ss:Size="12" ss:Bold="1" ss:Color="#0F172A"/>
   <Interior ss:Color="#F1F5F9" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="SubTitle">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Font ss:FontName="Tahoma" ss:Size="9" ss:Color="#475569"/>
  </Style>
  <Style ss:ID="Header">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:FontName="Tahoma" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#0F172A" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
   </Borders>
  </Style>
  <Style ss:ID="TextCell">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:FontName="Tahoma" ss:Size="10" ss:Color="#0F172A"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>
  <Style ss:ID="NumCell">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Font ss:FontName="Tahoma" ss:Size="10" ss:Color="#0F172A"/>
   <NumberFormat ss:Format="#,##0"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>
 </Styles>
 <Worksheet ss:Name="${safeSheetName}" ss:RightToLeft="1">
  <Table>
   ${colDefs}
   <Row ss:Height="28">
    <Cell ss:MergeAcross="${mergeAcross}" ss:StyleID="Title"><Data ss:Type="String">${safeTitle}</Data></Cell>
   </Row>
   <Row ss:Height="20">
    <Cell ss:MergeAcross="${mergeAcross}" ss:StyleID="SubTitle"><Data ss:Type="String">بازه گزارش: ${safeRange}</Data></Cell>
   </Row>
   <Row ss:Height="26">${headerCells}</Row>
   ${bodyRowsXml}
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <DisplayRightToLeft/>
   <FreezePanes/>
   <FrozenNoSplit/>
   <SplitHorizontal>3</SplitHorizontal>
   <TopRowBottomPane>3</TopRowBottomPane>
  </WorksheetOptions>
 </Worksheet>
</Workbook>`;
}
