import { crc32, deflateRawSync } from 'node:zlib';

import type {
  DepartureManifestGroup,
  DepartureOperation,
} from '@common/interfaces/grpc/booking/v1/booking';

const workbookContentType =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const spreadsheetNamespace =
  'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const documentRelationshipsNamespace =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packageRelationshipsNamespace =
  'http://schemas.openxmlformats.org/package/2006/relationships';

const translations = {
  vi: {
    sheet: 'Danh sách đoàn',
    filename: 'danh-sach-doan',
    code: 'Mã chuyến',
    tour: 'Hành trình',
    date: 'Ngày khởi hành',
    status: 'Trạng thái điều hành',
    operator: 'Người phụ trách',
    seats: 'Số chỗ đã xác nhận',
    meetingDate: 'Ngày tập trung',
    meetingTime: 'Giờ tập trung (giờ Việt Nam)',
    meetingPlace: 'Địa điểm tập trung',
    address: 'Địa chỉ',
    maps: 'Liên kết bản đồ',
    contactPhone: 'Số điện thoại liên hệ',
    meetingNotes: 'Lưu ý tập trung',
    columns: [
      'Mã đơn',
      'Họ tên',
      'Ngày sinh',
      'Nhóm tuổi',
      'Giới tính',
      'Số điện thoại',
      'Ghi chú',
      'Điểm danh',
    ],
    operation: {
      preparing: 'Chuẩn bị',
      gathering: 'Đang tập trung',
      departed: 'Đã khởi hành',
    },
    attendance: {
      present: 'Có mặt',
      absent: 'Vắng mặt',
      unmarked: 'Chưa điểm danh',
    },
    age: { adult: 'Người lớn', child: 'Trẻ em', infant: 'Em bé' },
    gender: { male: 'Nam', female: 'Nữ', other: 'Khác' },
  },
  en: {
    sheet: 'Passenger manifest',
    filename: 'passenger-manifest',
    code: 'Departure code',
    tour: 'Tour',
    date: 'Departure date',
    status: 'Operational status',
    operator: 'Departure operator',
    seats: 'Confirmed seats',
    meetingDate: 'Meeting date',
    meetingTime: 'Meeting time (Vietnam time)',
    meetingPlace: 'Meeting place',
    address: 'Address',
    maps: 'Map link',
    contactPhone: 'Contact phone',
    meetingNotes: 'Meeting notes',
    columns: [
      'Booking code',
      'Full name',
      'Date of birth',
      'Age group',
      'Gender',
      'Phone number',
      'Notes',
      'Attendance',
    ],
    operation: {
      preparing: 'Preparing',
      gathering: 'Gathering',
      departed: 'Departed',
    },
    attendance: { present: 'Present', absent: 'Absent', unmarked: 'Unmarked' },
    age: { adult: 'Adult', child: 'Child', infant: 'Infant' },
    gender: { male: 'Male', female: 'Female', other: 'Other' },
  },
};

function xml(value: string) {
  return value
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/_x[0-9a-f]{4}_/gi, '_x005F$&')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll('\r', '&#13;');
}

function zip(files: Record<string, string>) {
  const records: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  let directorySize = 0;

  for (const [name, value] of Object.entries(files)) {
    const filename = Buffer.from(name);
    const content = Buffer.from(
      '<?xml version="1.0" encoding="UTF-8"?>' + value,
    );
    const compressed = deflateRawSync(content);
    const checksum = crc32(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(filename.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    local.copy(central, 6, 4, 30);
    central.writeUInt32LE(offset, 42);

    records.push(local, filename, compressed);
    directory.push(central, filename);
    offset += local.length + filename.length + compressed.length;
    directorySize += central.length + filename.length;
  }

  const count = directory.length / 2;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(directorySize, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...records, ...directory, end]);
}

function translate(labels: Record<string, string>, value?: string) {
  return value && Object.hasOwn(labels, value) ? labels[value] : value;
}

export function departureManifestWorkbook(
  locale: keyof typeof translations,
  operation: DepartureOperation,
  groups: DepartureManifestGroup[],
) {
  const t = translations[locale];
  const { meeting } = operation;
  const details = [
    [t.code, operation.code],
    [t.tour, operation.tourTitle],
    [t.date, operation.departureDate],
    [t.status, translate(t.operation, operation.operationStatus)],
    [t.operator, operation.operatorName],
    [t.seats, operation.confirmedSeats],
    [t.meetingDate, meeting?.date],
    [t.meetingTime, meeting?.time],
    [t.meetingPlace, meeting?.locationName],
    [t.address, meeting?.address],
    [t.maps, meeting?.mapsUrl],
    [t.contactPhone, meeting?.contactPhone],
    [t.meetingNotes, meeting?.notes],
  ];
  const passengers = groups.flatMap(({ bookingCode, rows }) =>
    rows.map((row) => [
      bookingCode,
      row.name,
      row.dateOfBirth,
      translate(t.age, row.ageGroup),
      translate(t.gender, row.gender),
      row.phoneNumber,
      row.note,
      translate(t.attendance, row.attendanceStatus),
    ]),
  );
  const header = details.length + 2;
  const rows = [...details, [], t.columns, ...passengers];
  const sheetData = rows
    .map((row, index) => {
      const rowNumber = index + 1;
      const cells = row.map((value, column) => {
        const reference = 'ABCDEFGH'[column] + rowNumber;

        if (typeof value === 'number') {
          return `<c r="${reference}"><v>${value}</v></c>`;
        }
        if (value === undefined) {
          return '';
        }

        return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
      });

      return `<row r="${rowNumber}">${cells.join('')}</row>`;
    })
    .join('');
  const columns = [30, 32, 16, 16, 12, 19, 46, 20]
    .map(
      (width, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
    )
    .join('');

  return {
    contentType: workbookContentType,
    filename: `${t.filename}-${operation.code}.xlsx`,
    bytes: zip({
      '[Content_Types].xml':
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '</Types>',
      '_rels/.rels':
        `<Relationships xmlns="${packageRelationshipsNamespace}">` +
        `<Relationship Id="rId1" Type="${documentRelationshipsNamespace}/officeDocument" Target="xl/workbook.xml"/>` +
        '</Relationships>',
      'xl/workbook.xml':
        `<workbook xmlns="${spreadsheetNamespace}" xmlns:r="${documentRelationshipsNamespace}">` +
        `<sheets><sheet name="${xml(t.sheet)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels':
        `<Relationships xmlns="${packageRelationshipsNamespace}">` +
        `<Relationship Id="rId1" Type="${documentRelationshipsNamespace}/worksheet" Target="worksheets/sheet1.xml"/>` +
        '</Relationships>',
      'xl/worksheets/sheet1.xml':
        `<worksheet xmlns="${spreadsheetNamespace}"><cols>${columns}</cols><sheetData>${sheetData}</sheetData>` +
        `<autoFilter ref="A${header}:H${rows.length}"/></worksheet>`,
    }),
  };
}
