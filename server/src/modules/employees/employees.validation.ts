import { NOTE_MAX_LENGTH, readNoteEnvelopeHeader } from 'util/noteFormat';
import { optionalListYear } from 'util/list.util';
import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';
import { MODULES } from 'util/types.util';
import { CLOUD_STORAGE_MAX } from 'config/env.config';
import { storageAmountProblem } from 'util/storageLimits';

const paramSchema = z.object({ employee_id: z.string().cuid() });
export const iEmployeeParam: ValidationSchema = { schema: paramSchema, type: 'params' };

const optionalDate = z
    .union([z.literal(''), z.coerce.date()])
    .nullable()
    .optional()
    .transform((v) => (v ? v : null));

const requiredDate = z
    .preprocess((v) => (v === null || v === undefined ? '' : v), z.union([z.literal(''), z.coerce.date()]))
    .refine((v): v is Date => v !== '', { message: 'This field is required.' });

const permissionSchema = z
    .object({
        module: z.enum(MODULES),
        type: z.enum(['READ', 'WRITE']),
        amount: z.number().int().optional(),
    })
    .superRefine((permission, ctx) => {
        if (permission.module !== 'STORAGE') {
            if (permission.amount !== undefined)
                ctx.addIssue({ code: 'custom', message: 'Amount is only allowed for Storage.', path: ['amount'] });
            return;
        }
        const problem =
            permission.amount === undefined
                ? 'Storage size is required.'
                : storageAmountProblem(permission.amount, CLOUD_STORAGE_MAX);
        if (problem) ctx.addIssue({ code: 'custom', message: problem, path: ['amount'] });
    });

const addressEntrySchema = z.object({
    type: z.enum(['CURRENT', 'PERMANENT', 'OFFICE', 'MAILING']),
    address: z.string().min(1).max(300),
});
const addressesSchema = z.array(addressEntrySchema).max(10).optional();

const accountEntrySchema = z.object({
    account_type: z.enum(['SALARY', 'SAVINGS', 'CURRENT', 'NRI', 'JOINT']),
    account_name: z.string().min(1).max(100),
    bank_name: z.string().min(1).max(100),
    account_no: z.string().min(1).max(50),
    ifsc_no: z.string().min(1).max(50),
    branch_name: z.string().min(1).max(100),
    branch_city: z.string().min(1).max(100),
});
const accountsSchema = z.array(accountEntrySchema).max(10).optional();

const recordEntrySchema = z.object({
    id: z.string().cuid().optional(),
    name: z.string().min(1).max(50),
    number: z.string().min(1).max(50),
});
const recordsSchema = z.array(recordEntrySchema).max(100).optional();

const NATIONALITY_VALUES = [
    'ALGERIAN',
    'ANGOLAN',
    'BENINESE',
    'BOTSWANAN',
    'BURKINABE',
    'BURUNDIAN',
    'CABO_VERDEAN',
    'CAMEROONIAN',
    'CENTRAL_AFRICAN',
    'CHADIAN',
    'COMORAN',
    'CONGOLESE',
    'CONGOLESE_DRC',
    'DJIBOUTIAN',
    'EGYPTIAN',
    'EQUATORIAL_GUINEAN',
    'ERITREAN',
    'SWATI',
    'ETHIOPIAN',
    'GABONESE',
    'GAMBIAN',
    'GHANAIAN',
    'GUINEAN',
    'GUINEA_BISSAUAN',
    'IVORIAN',
    'KENYAN',
    'BASOTHO',
    'LIBERIAN',
    'LIBYAN',
    'MALAGASY',
    'MALAWIAN',
    'MALIAN',
    'MAURITANIAN',
    'MAURITIAN',
    'MOROCCAN',
    'MOZAMBICAN',
    'NAMIBIAN',
    'NIGERIEN',
    'NIGERIAN',
    'RWANDAN',
    'SAO_TOMEAN',
    'SENEGALESE',
    'SEYCHELLOIS',
    'SIERRA_LEONEAN',
    'SOMALI',
    'SOUTH_AFRICAN',
    'SOUTH_SUDANESE',
    'SUDANESE',
    'TANZANIAN',
    'TOGOLESE',
    'TUNISIAN',
    'UGANDAN',
    'ZAMBIAN',
    'ZIMBABWEAN',
    'ANTIGUAN_BARBUDAN',
    'ARGENTINE',
    'BAHAMIAN',
    'BARBADIAN',
    'BELIZEAN',
    'BOLIVIAN',
    'BRAZILIAN',
    'CANADIAN',
    'CHILEAN',
    'COLOMBIAN',
    'COSTA_RICAN',
    'CUBAN',
    'DOMINICAN',
    'DOMINICAN_REPUBLIC_NATIONAL',
    'ECUADORIAN',
    'SALVADORAN',
    'GRENADIAN',
    'GUATEMALAN',
    'GUYANESE',
    'HAITIAN',
    'HONDURAN',
    'JAMAICAN',
    'MEXICAN',
    'NICARAGUAN',
    'PANAMANIAN',
    'PARAGUAYAN',
    'PERUVIAN',
    'KITTITIAN_NEVISIAN',
    'SAINT_LUCIAN',
    'VINCENTIAN',
    'SURINAMESE',
    'TRINIDADIAN_TOBAGONIAN',
    'AMERICAN',
    'URUGUAYAN',
    'VENEZUELAN',
    'AFGHAN',
    'ARMENIAN',
    'AZERBAIJANI',
    'BAHRAINI',
    'BANGLADESHI',
    'BHUTANESE',
    'BRUNEIAN',
    'CAMBODIAN',
    'CHINESE',
    'CYPRIOT',
    'GEORGIAN',
    'INDIAN',
    'INDONESIAN',
    'IRANIAN',
    'IRAQI',
    'ISRAELI',
    'JAPANESE',
    'JORDANIAN',
    'KAZAKHSTANI',
    'KUWAITI',
    'KYRGYZ',
    'LAOTIAN',
    'LEBANESE',
    'MALAYSIAN',
    'MALDIVIAN',
    'MONGOLIAN',
    'BURMESE',
    'NEPALI',
    'NORTH_KOREAN',
    'OMANI',
    'PAKISTANI',
    'PALESTINIAN',
    'FILIPINO',
    'QATARI',
    'SAUDI',
    'SINGAPOREAN',
    'SOUTH_KOREAN',
    'SRI_LANKAN',
    'SYRIAN',
    'TAJIK',
    'THAI',
    'EAST_TIMORESE',
    'TURKISH',
    'TURKMEN',
    'EMIRATI',
    'UZBEK',
    'VIETNAMESE',
    'YEMENI',
    'ALBANIAN',
    'ANDORRAN',
    'AUSTRIAN',
    'BELARUSIAN',
    'BELGIAN',
    'BOSNIAN_HERZEGOVINIAN',
    'BULGARIAN',
    'CROATIAN',
    'CZECH',
    'DANISH',
    'ESTONIAN',
    'FINNISH',
    'FRENCH',
    'GERMAN',
    'GREEK',
    'HUNGARIAN',
    'ICELANDIC',
    'IRISH',
    'ITALIAN',
    'LATVIAN',
    'LIECHTENSTEINER',
    'LITHUANIAN',
    'LUXEMBOURGISH',
    'MALTESE',
    'MOLDOVAN',
    'MONACAN',
    'MONTENEGRIN',
    'DUTCH',
    'MACEDONIAN',
    'NORWEGIAN',
    'POLISH',
    'PORTUGUESE',
    'ROMANIAN',
    'RUSSIAN',
    'SAMMARINESE',
    'SERBIAN',
    'SLOVAK',
    'SLOVENIAN',
    'SPANISH',
    'SWEDISH',
    'SWISS',
    'UKRAINIAN',
    'BRITISH',
    'VATICAN',
    'AUSTRALIAN',
    'FIJIAN',
    'I_KIRIBATI',
    'MARSHALLESE',
    'MICRONESIAN',
    'NAURUAN',
    'NEW_ZEALANDER',
    'PALAUAN',
    'PAPUA_NEW_GUINEAN',
    'SAMOAN',
    'SOLOMON_ISLANDER',
    'TONGAN',
    'TUVALUAN',
    'VANUATUAN',
    'OTHER',
] as const;

const RELIGION_VALUES = [
    'HINDU',
    'MUSLIM',
    'CHRISTIAN',
    'SIKH',
    'BUDDHIST',
    'JAIN',
    'PARSI',
    'JEWISH',
    'BAHAI',
    'SHINTO',
    'TAOIST',
    'CONFUCIAN',
    'PAGAN',
    'RASTAFARIAN',
    'SPIRITUAL_NOT_RELIGIOUS',
    'AGNOSTIC',
    'ATHEIST',
    'NONE',
    'OTHER',
] as const;

const memberEntrySchema = z
    .object({
        type: z.enum(['FATHER', 'MOTHER', 'SPOUSE', 'CHILD']),
        name: z.string().min(1).max(100),
        phone_code: z.string().min(1).max(5),
        phone: z.string().regex(/^\d{4,15}$/),
        email: z.string().email().max(100),
        gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
        blood_group: z.enum(['A_POS', 'A_NEG', 'B_POS', 'B_NEG', 'AB_POS', 'AB_NEG', 'O_POS', 'O_NEG']),
        qualification: z.enum(['SECONDARY', 'INTERMEDIATE', 'DIPLOMA', 'BACHELORS', 'MASTERS', 'DOCTORATE']),
        nationality: z.enum(NATIONALITY_VALUES),
        religion: z.enum(RELIGION_VALUES),
        birth_date: requiredDate,
        anniversary_date: optionalDate,
    })
    .refine((data) => data.type !== 'SPOUSE' || !!data.anniversary_date, {
        message: 'Anniversary date is required.',
        path: ['anniversary_date'],
    });
const membersSchema = z.array(memberEntrySchema).max(10).optional();

const createSchema = z.object({
    name: z.string().min(1).max(100),
    phone_code: z.string().min(1).max(5),
    phone: z.string().regex(/^\d{4,15}$/, 'Enter a valid phone number.'),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
    qualification: z.enum(['SECONDARY', 'INTERMEDIATE', 'DIPLOMA', 'BACHELORS', 'MASTERS', 'DOCTORATE']),
    designation: z.string().min(1).max(100),
    department: z.string().min(1).max(100),
    birth_date: optionalDate,
    blood_group: z.enum(['A_POS', 'A_NEG', 'B_POS', 'B_NEG', 'AB_POS', 'AB_NEG', 'O_POS', 'O_NEG']),
    marital_status: z.enum(['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED']).optional().nullable(),
    nationality: z.enum(NATIONALITY_VALUES).optional().nullable(),
    religion: z.enum(RELIGION_VALUES).optional().nullable(),
    email: z.string().email().max(100),
    members: membersSchema,
    addresses: addressesSchema,
    records: recordsSchema,
    accounts: accountsSchema,
    start_time: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid start time format.'),
    working_hours: z.number().int().min(1).max(24),
    break_duration: z.number().int().min(0).max(999),
    setting_birthday_wish: z.boolean().optional(),
    setting_generate_attendance: z.boolean().optional(),
    setting_task_reminders: z.boolean().optional(),
    is_owner: z.boolean().optional(),
    permissions: z.array(permissionSchema).optional(),
});

const updateSchema = createSchema
    .partial()
    .refine((data) => Object.keys(data).length > 0, { message: 'At least one field required.' });

export const iCreate: ValidationSchema = { schema: createSchema, type: 'body' };
export const iUpdate: ValidationSchema = { schema: updateSchema, type: 'body' };

const noteSchema = z.object({
    content: z
        .string()
        .max(NOTE_MAX_LENGTH)
        .refine((content) => !content || readNoteEnvelopeHeader(content)),
});
export const iNote: ValidationSchema = { schema: noteSchema, type: 'body' };

const checkSchema = z.object({
    phone: z.string().nullish(),
    email: z.string().nullish(),
    is_owner: z.boolean().nullish(),
    exclude_id: z.string().nullish(),
});
export const iCheck: ValidationSchema = { schema: checkSchema, type: 'body' };

const employeeFileParamSchema = z.discriminatedUnion('type', [
    z.object({
        employee_id: z.string().cuid(),
        type: z.enum(['avatar', 'photo']),
        filename: z.string().regex(/^\d{26}\.webp$/),
    }),
    z.object({
        employee_id: z.string().cuid(),
        type: z.literal('document'),
        filename: z.string().regex(/^\d{26}\.pdf$/),
    }),
]);
export const iEmployeeFileParam: ValidationSchema = { schema: employeeFileParamSchema, type: 'params' };

export const NEW_FILE = 'new';

const recordModifyParamSchema = z.discriminatedUnion('type', [
    z.object({
        employee_id: z.string().cuid(),
        type: z.literal('photo'),
        filename: z.union([z.literal(NEW_FILE), z.string().regex(/^\d{26}\.webp$/)]),
    }),
    z.object({
        employee_id: z.string().cuid(),
        type: z.literal('document'),
        filename: z.union([z.literal(NEW_FILE), z.string().regex(/^\d{26}\.pdf$/)]),
    }),
]);
export const iRecordModifyParam: ValidationSchema = { schema: recordModifyParamSchema, type: 'params' };

const recordUploadSchema = z.object({ record_id: z.string().cuid().optional() });
export const iRecordUpload: ValidationSchema = { schema: recordUploadSchema, type: 'body' };

const recordFileParamSchema = z.discriminatedUnion('type', [
    z.object({
        employee_id: z.string().cuid(),
        type: z.literal('photo'),
        filename: z.string().regex(/^\d{26}\.webp$/),
    }),
    z.object({
        employee_id: z.string().cuid(),
        type: z.literal('document'),
        filename: z.string().regex(/^\d{26}\.pdf$/),
    }),
]);
export const iRecordFileParam: ValidationSchema = { schema: recordFileParamSchema, type: 'params' };

export type EmployeeParam = z.infer<typeof paramSchema>;
export type PermissionInput = z.infer<typeof permissionSchema>;
export type CreateBody = z.infer<typeof createSchema>;
export type UpdateBody = z.infer<typeof updateSchema>;
export type NoteBody = z.infer<typeof noteSchema>;
export type CheckBody = z.infer<typeof checkSchema>;
export type RecordModifyParam = z.infer<typeof recordModifyParamSchema>;
export type RecordUploadBody = z.infer<typeof recordUploadSchema>;
export type RecordFileParam = z.infer<typeof recordFileParamSchema>;
export type EmployeeFileParam = z.infer<typeof employeeFileParamSchema>;

const listSchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    year: optionalListYear,
});
export const iList: ValidationSchema = { schema: listSchema, type: 'query' };
export type ListQuery = z.infer<typeof listSchema>;
