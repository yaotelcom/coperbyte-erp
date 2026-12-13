// Auto-ported business logic (all 115 GET/POST actions) running on PostgreSQL Unit-of-Work
export function createBusinessLogic(runtime) {
  const {
    SpreadsheetApp, DriveApp, CacheService, PropertiesService,
    Utilities, MailApp, UrlFetchApp, LockService, ScriptApp,
    ContentService, Logger,
  } = runtime;

/**
 * Finger Chops Ventures — Production Google Sheets & Drive Backend (v4.1)
 * SECURITY SUITE + DEDICATED CASHIER COUNTER PAYMENTS (CASH/POS/TRANSFER/CHEQUE/SPLIT) + STAFF ASSISTED ORDERING (ORDER ON BEHALF OF CUSTOMER) + CUSTOMER CREDIT PURCHASES & RECEIVABLES + OMNICHANNEL CUSTOMER SERVICE HUB + EXECUTIVE & INTERNAL CONTROL DASHBOARD (MD/CEO, COO, GICM) + STORE (QA/QC EXPIRY VETTING) + PRE-MIX + MIXING + BAKERS + PACKAGING/QAQC + FG STORE + SALES UNIT + MARKETERS + HR + EXPENSES + ACCOUNTING:
 *   - Salted Iterated SHA-256 PIN / Password Encryption (+ Server Pepper)
 *   - Multi-Factor Authentication (Authenticator App TOTP / Email OTP / Termii SMS OTP)
 *   - Enforced Password / PIN Change at First Login (and after every Admin Reset)
 *
 * UPGRADE / DEPLOYMENT STEPS:
 *   1. Open your Google Sheet ("Finger Chops Online Orders") -> Extensions -> Apps Script.
 *   2. Replace all code in Code.gs with this file and click Save (Ctrl + S).
 *   3. In the top toolbar dropdown, select "upgradeSecurityColumns" and click Run ONCE.
 *      -> Safely adds MFA & First-Login columns to Staff_Users and Customers,
 *         encrypts any remaining plaintext PINs, and enables MFA policy settings.
 *   4. Click Deploy -> Manage deployments -> Edit (pencil) -> Version: "New version" -> Deploy.
 *      (Keeps your exact same /exec URL!)
 */

const SHEETS = {
  ORDERS: 'Orders',
  CUSTOMERS: 'Customers',
  STAFF: 'Staff_Users',
  PRODUCTS: 'Products',
  SETTINGS: 'Settings',
  AUDIT: 'Audit_Log',
  MARKETER_SALES: 'Marketer_Sales',
  RAW_MATERIALS: 'Raw_Materials',
  INVENTORY_TXNS: 'Inventory_Transactions',
  PREMIX_STOCK: 'PreMix_Stock',
  PREMIX_RECEIVES: 'PreMix_Receives',
  PREMIX_ISSUES: 'PreMix_Issues',
  MIXING_STOCK: 'Mixing_Stock',
  MIXING_RECEIVES: 'Mixing_Receives',
  MIXING_BATCHES: 'Mixing_Batches',
  BAKING_BATCHES: 'Baking_Batches',
  FINISHED_STOCK: 'Finished_Goods_Stock',
  PACKAGING_QAQC: 'Packaging_QAQC',
  FG_RECEIVES: 'FG_Receives',
  FG_STOCK: 'FG_Stock',
  FG_ISSUES: 'FG_Issues',
  SALES_RECEIVES: 'Sales_Receives',
  SALES_STOCK: 'Sales_Stock',
  SALES_RELEASES: 'Sales_Releases',
  HR_EMPLOYEES: 'HR_Employees',
  HR_ATTENDANCE: 'HR_Attendance',
  HR_LEAVES: 'HR_Leave_Requests',
  HR_LOANS: 'HR_Staff_Loans',
  HR_PAYROLL: 'HR_Payroll',
  HR_PHOTOS: 'HR_Staff_Photos',
  EXPENSES: 'Expenses',
  CHART_OF_ACCOUNTS: 'Chart_of_Accounts',
  GL_JOURNAL: 'GL_Journal',
  CONTROL_FLAGS: 'Executive_Control_Flags',
  TICKETS: 'Customer_Tickets',
  CREDIT_PAYMENTS: 'Customer_Credit_Payments',
  CASHIER_PAYMENTS: 'Cashier_Payments',
  MAINT_EQUIPMENT: 'Maintenance_Equipment',
  MAINT_WORK_ORDERS: 'Maintenance_WorkOrders',
  SPARE_PARTS: 'Spare_Parts_Inventory',
  SPARE_PARTS_TXNS: 'Spare_Parts_Txns',
  CUSTOMER_REGISTER: 'Customer_Register',
  CUSTOMER_PHOTOS: 'Customer_Photos',
  BACKUP_LOGS: 'Backup_Logs',
  HELP_DESK: 'Staff_HelpDesk_Tickets',
  REGISTERED_DEVICES: 'Registered_Devices',
};

const RECEIPT_FOLDER_NAME = 'Finger Chops Payment Receipts';
const WAYBILL_FOLDER_NAME = 'Finger Chops Store Waybills';
const EXPENSE_FOLDER_NAME = 'Finger Chops Expense Vouchers';
const SUPPORT_FOLDER_NAME = 'Finger Chops Support Evidence';
const MAINT_FOLDER_NAME = 'Finger Chops Maintenance Photos';
const CUST_DOCS_FOLDER_NAME = 'Finger Chops Customer Documents';
const CUST_PHOTOS_FOLDER_NAME = 'Finger Chops Customer Photos';
const STAFF_PHOTOS_FOLDER_NAME = 'Finger Chops Staff Photos';
const BACKUP_FOLDER_NAME = 'Finger Chops Database Backups';
const HELPDESK_FOLDER_NAME = 'Finger Chops HelpDesk Attachments';
const SESSION_TTL_SECONDS = 21600;   // 6 hours
const CHALLENGE_TTL_SECONDS = 600;   // 10 minutes
const OTP_TTL_SECONDS = 300;         // 5 minutes
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 30000;
const MIN_NEW_PASSWORD_LEN = 6;
const VALID_STAFF_ROLES = ['Admin', 'MD_CEO', 'COO', 'InternalControl', 'InternalControlOfficer1', 'CustomerService', 'HR', 'Accounts', 'Cashier', 'Dispatch', 'Storekeeper', 'PreMix', 'Mixer', 'Baker', 'Packaging', 'QAQC', 'FGStore', 'SalesUnit', 'Marketer', 'Maintenance', 'ITSupport', 'Viewer'];
const IT_HELPDESK_ROLES = ['Admin', 'ITSupport'];
const MAINT_HELPDESK_ROLES = ['Admin', 'Maintenance', 'Dispatch'];
const HELPDESK_OVERSIGHT_ROLES = ['Admin', 'ITSupport', 'Maintenance', 'Dispatch', 'MD_CEO', 'COO', 'InternalControl', 'InternalControlOfficer1', 'Viewer'];
const MAINT_MANAGE_ROLES = ['Admin', 'Maintenance', 'Dispatch', 'Storekeeper'];
const MAINT_APPROVE_ROLES = ['Admin', 'Dispatch', 'Accounts'];
const SPARE_PART_APPROVE_ROLES = ['Admin', 'InternalControl', 'InternalControlOfficer1'];
const SPARE_PART_RELEASE_ROLES = ['Admin', 'Storekeeper'];
const CUST_REG_CREATE_ROLES = ['Admin', 'CustomerService', 'SalesUnit', 'Dispatch', 'Marketer'];
const CUST_REG_VIEW_ROLES = ['Admin', 'CustomerService', 'SalesUnit', 'Dispatch', 'Marketer', 'Accounts', 'Cashier', 'MD_CEO', 'COO', 'InternalControl', 'InternalControlOfficer1', 'Viewer'];
const CUST_REG_APPROVE_ROLES = ['Admin', 'Accounts', 'MD_CEO', 'COO'];
const TICKET_HUB_ROLES = ['Admin', 'CustomerService', 'MD_CEO', 'COO', 'InternalControl', 'InternalControlOfficer1', 'Viewer'];
const EXECUTIVE_ROLES = ['MD_CEO', 'COO', 'InternalControl', 'InternalControlOfficer1'];
const FULL_OVERSIGHT_ROLES = ['Admin', 'MD_CEO', 'COO', 'InternalControl', 'InternalControlOfficer1', 'Viewer'];
const STAFF_ORDER_ROLES = ['Admin', 'SalesUnit', 'Dispatch', 'CustomerService', 'Accounts', 'Marketer'];
const STAFF_ORDER_VIEW_ROLES = ['Admin', 'SalesUnit', 'Dispatch', 'CustomerService', 'Accounts', 'Cashier', 'Marketer', 'MD_CEO', 'COO', 'InternalControl', 'InternalControlOfficer1', 'Viewer'];
const CASHIER_COLLECT_ROLES = ['Admin', 'Cashier', 'Accounts'];
const CASHIER_VIEW_ROLES = ['Admin', 'Cashier', 'Accounts', 'MD_CEO', 'COO', 'InternalControl', 'InternalControlOfficer1', 'Viewer'];
const HASH_PREFIX = 'sha256$';
const HASH_ROUNDS = 100;

const ORDER_HEADERS = [
  'Order ID', 'Timestamp', 'Customer Name', 'Phone / WhatsApp', 'Email',
  'Pickup Date', 'Pickup Time', 'Notify Channels', 'Items Ordered',
  'Total Units', 'Total Amount (NGN)', 'Payment Ref', 'Receipt Link',
  'Status', 'Last Notified At', 'Last Notified Via', 'Driver / Pickup Notes',
  'Items JSON', 'Customer Code',
  'Payment Type', 'Credit Due Date', 'Credit Approval Status', 'Credit Approved By',
  'Amount Paid (NGN)', 'Balance Due (NGN)', 'Credit Payment Status',
  'Order Source', 'Placed By Staff', 'Placed By Role'
];

const STAFF_HEADERS = [
  'Staff ID', 'Full Name', 'Username', 'Role', 'PIN', 'Status', 'Created At', 'Last Login',
  'Email', 'Phone', 'MFA Enabled', 'MFA Method', 'TOTP Secret', 'Must Change Password'
];

const CUSTOMER_HEADERS = [
  'Customer Code', 'Customer / Business Name', 'Phone / WhatsApp', 'Email',
  'Access PIN', 'Status', 'Default Notes', 'Created At',
  'MFA Enabled', 'MFA Method', 'TOTP Secret', 'Must Change Password',
  'Credit Enabled', 'Credit Limit (NGN)', 'Credit Terms (Days)', 'Credit Used (NGN)'
];

const CREDIT_PAYMENT_HEADERS = [
  'Payment ID', 'Timestamp', 'Payment Date', 'Order ID', 'Customer Code',
  'Customer Name', 'Amount Paid (NGN)', 'Payment Method', 'Payment Ref',
  'Receipt URL', 'Recorded By', 'Recorded Role', 'GL Entry ID', 'Notes'
];

const CASHIER_PAYMENT_HEADERS = [
  'Receipt ID', 'Timestamp', 'Payment Date', 'Order ID', 'Customer Code',
  'Customer Name', 'Phone', 'Order Total (NGN)', 'Amount Paid Now (NGN)',
  'Payment Summary', 'Cash Tendered (NGN)', 'Change Given (NGN)',
  'Payment Ref', 'Proof / Slip URL', 'Counter / Shift',
  'Cashier Name', 'Cashier Role', 'Status', 'GL Entry ID',
  'Notes', 'Split Legs JSON'
];

const PRODUCT_HEADERS = [
  'Product ID', 'Product Name', 'Wholesale Price (NGN)', 'Tag', 'Unit', 'Active'
];

const MARKETER_SALES_HEADERS = [
  'Record ID', 'Timestamp', 'Business Date', 'Marketer Name', 'Marketer Staff ID',
  'Sales Point', 'Items Collected Summary', 'Total Collected', 'Total Pickup Value (NGN)',
  'Pickup Approval Status', 'Pickup Approved By', 'Pickup Approved At', 'Pickup Notes',
  'Total Sold', 'Total Returned', 'Variance', 'Expected Sales Value (NGN)',
  'Amount Remitted (NGN)', 'Remittance Balance (NGN)',
  'Return Approval Status', 'Return Approved By', 'Return Approved At', 'Return / Settlement Notes',
  'Items JSON'
];

const RAW_MATERIAL_HEADERS = [
  'Material ID', 'Material Name', 'Category', 'Unit', 'Current Stock',
  'Reorder Level (Min)', 'Max / Par Level', 'Unit Cost (NGN)', 'Stock Value (NGN)',
  'Stock Status', 'Storage Location', 'Last Restocked At', 'Active'
];

const INVENTORY_TXN_HEADERS = [
  'Txn ID', 'Timestamp', 'Business Date', 'Txn Type', 'Material ID', 'Material Name',
  'Unit', 'Quantity', 'Unit Cost (NGN)', 'Total Value (NGN)', 'Supplier / Destination',
  'Waybill / Invoice Ref', 'Storage Location', 'Stock Before', 'Stock After',
  'Requested By', 'Requested Role', 'Approval Status',
  'L1 Approved By', 'L1 Approved At', 'L2 Approved By', 'L2 Approved At',
  'Notes', 'Waybill / Receipt URL',
  'Batch / Lot No', 'Manufacture Date', 'Expiry Date', 'Shelf Life Status',
  'QAQC Status', 'QAQC Checklist JSON', 'QAQC Vetted By', 'QAQC Vetted At', 'QAQC Notes'
];

const DEFAULT_STORE_QAQC_CHECKLIST = [
  { key: 'expiry_verified', label: 'Expiry / Best-Before Date Verified & Acceptable Shelf Life', passed: false },
  { key: 'seal_packaging', label: 'Packaging / Bags Intact, Properly Sealed & Uncontaminated', passed: false },
  { key: 'no_infestation_moisture', label: 'Free from Pests, Mold, Caking & Moisture Damage', passed: false },
  { key: 'label_coa_verified', label: 'Batch/Lot No, Manufacturer Label & NAFDAC/COA Verified', passed: false },
  { key: 'sensory_spec_ok', label: 'Color, Odor & Visual Appearance Meet Bakery Spec', passed: false },
];

const DEFAULT_RAW_MATERIALS_SEED = [
  ['RM-001', 'Baking Flour (50kg Bag)', 'Flour & Dry Mix', '50kg Bag', 0, 20, 100, 68000, 0, 'Out of Stock', 'Main Dry Store', '', 'TRUE'],
  ['RM-002', 'Granulated Sugar (50kg Bag)', 'Sweeteners & Dairy', '50kg Bag', 0, 10, 50, 72000, 0, 'Out of Stock', 'Main Dry Store', '', 'TRUE'],
  ['RM-003', 'Margarine / Bakery Butter (Carton)', 'Fats & Oils', 'Carton', 0, 10, 40, 38000, 0, 'Out of Stock', 'Cool Store', '', 'TRUE'],
  ['RM-004', 'Instant Dry Yeast (Pack)', 'Yeast & Improvers', 'Pack', 0, 15, 60, 4500, 0, 'Out of Stock', 'Main Dry Store', '', 'TRUE'],
  ['RM-005', 'Bread Improver (Pack)', 'Yeast & Improvers', 'Pack', 0, 10, 40, 6500, 0, 'Out of Stock', 'Main Dry Store', '', 'TRUE'],
  ['RM-006', 'Baking Salt (25kg Bag)', 'Flour & Dry Mix', '25kg Bag', 0, 5, 20, 9500, 0, 'Out of Stock', 'Main Dry Store', '', 'TRUE'],
  ['RM-007', 'Vegetable Oil (25L Keg)', 'Fats & Oils', '25L Keg', 0, 5, 25, 48000, 0, 'Out of Stock', 'Main Dry Store', '', 'TRUE'],
  ['RM-008', 'Milk Powder (25kg Bag)', 'Sweeteners & Dairy', '25kg Bag', 0, 4, 15, 95000, 0, 'Out of Stock', 'Main Dry Store', '', 'TRUE'],
  ['RM-009', 'Mixed Fruit / Raisins (Carton)', 'Additives & Fillings', 'Carton', 0, 5, 20, 42000, 0, 'Out of Stock', 'Cool Store', '', 'TRUE'],
  ['RM-010', 'Bread Packaging Nylon (Bundle)', 'Packaging & Nylon', 'Bundle', 0, 20, 100, 12000, 0, 'Out of Stock', 'Packaging Store', '', 'TRUE'],
];

const PREMIX_STOCK_HEADERS = [
  'Material ID', 'Material Name', 'Category', 'Unit',
  'Total Received', 'Total Issued', 'Current PreMix Stock',
  'Unit Cost (NGN)', 'Stock Value (NGN)', 'Last Updated At'
];

const PREMIX_RECEIVE_HEADERS = [
  'Receive ID', 'Timestamp', 'Business Date', 'Store Txn ID',
  'Material ID', 'Material Name', 'Unit',
  'Qty Issued by Store', 'Qty Confirmed by PreMix', 'Transit Variance',
  'Unit Cost (NGN)', 'Total Value (NGN)', 'Batch / Ref',
  'Store Approved By', 'Receipt Status', 'Received By', 'Received At', 'Notes'
];

const PREMIX_ISSUE_HEADERS = [
  'Issue ID', 'Timestamp', 'Business Date', 'Issue Mode',
  'PreMix Batch Name', 'Target Bread / Product', 'Output Qty', 'Output Unit',
  'Production Shift / Team', 'Receiving Operator', 'Ingredients Summary',
  'Total Material Cost (NGN)', 'Prepared By', 'Prepared Role',
  'Approval Status', 'Approved By', 'Approved At', 'Notes', 'Ingredients JSON'
];

const MIXING_STOCK_HEADERS = [
  'Item ID', 'Item Name', 'Item Type', 'Source Unit', 'Unit',
  'Total Received', 'Total Used in Dough', 'Current Mixing Stock',
  'Unit Cost (NGN)', 'Stock Value (NGN)', 'Last Updated At'
];

const MIXING_RECEIVE_HEADERS = [
  'Receive ID', 'Timestamp', 'Business Date', 'Source Unit', 'Source Ref ID',
  'Item Type', 'Item ID', 'Item Name', 'Unit',
  'Qty Issued', 'Qty Confirmed', 'Transit Variance',
  'Unit Cost (NGN)', 'Total Value (NGN)', 'Source Approved By',
  'Receipt Status', 'Received By', 'Received At', 'Notes'
];

const MIXING_BATCH_HEADERS = [
  'Dough Batch ID', 'Timestamp', 'Business Date', 'Production Shift', 'Mixer Machine',
  'Target Bread / Product', 'Dough Output Qty', 'Dough Unit', 'Expected Loaf Yield',
  'Mixing Time (Mins)', 'Water / Ice Qty (L)', 'Dough Temp (C)', 'Inputs Summary',
  'Total Input Cost (NGN)', 'Prepared By', 'Prepared Role', 'Approval Status',
  'Verified By', 'Verified At', 'Receiving Baker', 'Notes', 'Inputs JSON'
];

const BAKING_BATCH_HEADERS = [
  'Batch ID', 'Timestamp', 'Business Date', 'Production Shift', 'Oven / Line',
  'Lead Baker', 'Baker Staff ID', 'Linked PreMix Issue ID', 'PreMix / Input Ref',
  'Baked Products Summary', 'Total Successful Loaves', 'Total Rejected / Damaged',
  'Yield Rate (%)', 'Wholesale Output Value (NGN)', 'Crates / Trays',
  'Approval Status', 'Verified By', 'Verified At', 'Notes', 'Items JSON', 'Logged By Role'
];

const FINISHED_STOCK_HEADERS = [
  'Product ID', 'Product Name', 'Unit', 'Wholesale Price (NGN)',
  'Total Baked (Successful)', 'Total Released', 'Current Baked Stock',
  'Stock Value (NGN)', 'Last Baked At', 'Last Updated At'
];

const PACKAGING_QAQC_HEADERS = [
  'Pkg ID', 'Timestamp', 'Business Date', 'Baking Batch ID', 'Production Shift',
  'Oven / Line', 'Lead Baker', 'Total Baked Received', 'Total Perfect (Grade A)',
  'Total Non-Perfect Sellable (Grade B)', 'Total Damaged (Grade C)', 'Sorting Variance',
  'Wraps / Nylons Used', 'Packaging Line', 'Sorting Summary', 'QAQC Status',
  'Sorted / Packed By', 'QAQC Inspector', 'QAQC Approved At', 'QAQC Notes', 'Items JSON'
];

const FG_RECEIVE_HEADERS = [
  'Receive ID', 'Timestamp', 'Business Date', 'Pkg ID', 'Baking Batch ID',
  'Product ID', 'Product Name', 'Grade', 'Unit', 'Qty Issued by Packaging',
  'Qty Confirmed by FG Store', 'Transit Variance', 'Unit Price (NGN)',
  'Total Value (NGN)', 'QAQC Approved By', 'Receipt Status', 'Received By',
  'Received At', 'Notes'
];

const FG_STOCK_HEADERS = [
  'Stock Key', 'Product ID', 'Product Name', 'Grade', 'Unit', 'Unit Price (NGN)',
  'Total Received', 'Total Issued to Sales', 'Current FG Stock',
  'Stock Value (NGN)', 'Last Received At', 'Last Updated At'
];

const FG_ISSUE_HEADERS = [
  'Issue ID', 'Timestamp', 'Business Date', 'Destination Sales Unit',
  'Receiving Sales Officer', 'Items Summary', 'Total Perfect Qty',
  'Total Non-Perfect Qty', 'Total Qty', 'Total Value (NGN)', 'Issued By',
  'Issued Role', 'Approval Status', 'Approved By', 'Approved At', 'Notes', 'Items JSON'
];

const SALES_RECEIVE_HEADERS = [
  'Receive ID', 'Timestamp', 'Business Date', 'FG Issue ID', 'Product ID',
  'Product Name', 'Grade', 'Unit', 'Qty Issued by FG Store',
  'Qty Confirmed by Sales Unit', 'Transit Variance', 'Unit Price (NGN)',
  'Total Value (NGN)', 'FG Approved By', 'Receipt Status', 'Received By',
  'Received At', 'Notes'
];

const SALES_STOCK_HEADERS = [
  'Stock Key', 'Product ID', 'Product Name', 'Grade', 'Unit', 'Unit Price (NGN)',
  'Total Received', 'Total Released', 'Current Sales Stock',
  'Stock Value (NGN)', 'Last Updated At'
];

const SALES_RELEASE_HEADERS = [
  'Release ID', 'Timestamp', 'Business Date', 'Recipient Type', 'Recipient Name',
  'Recipient Ref / Code', 'Phone / Contact', 'Sales Point / Counter',
  'Items Summary', 'Total Units', 'Total Amount (NGN)', 'Release Status',
  'Prepared By', 'Payment Method', 'Payment Ref / Receipt No',
  'Amount Confirmed (NGN)', 'Cashier Confirmed By', 'Cashier Confirmed At',
  'Cashier Notes', 'Released By', 'Released At', 'Release Notes', 'Items JSON'
];

const HR_EMPLOYEE_HEADERS = [
  'Employee ID', 'Staff ID', 'Biometric Machine ID', 'Full Name', 'Department',
  'Job Title', 'Employment Type', 'Phone', 'Email', 'Hire Date', 'Work Shift',
  'Basic Salary (NGN)', 'Housing Allowance (NGN)', 'Transport Allowance (NGN)',
  'Other Allowances (NGN)', 'Bank Name', 'Account Number', 'Account Name',
  'Guarantor / Emergency Contact', 'Annual Leave Days', 'Employment Status',
  'Onboarding Checklist JSON', 'Offboarding Checklist JSON', 'Exit Date',
  'Exit Reason', 'Notes', 'Created At', 'Updated At',
  'Gender', 'Date of Birth', 'Marital Status', 'Nationality', 'State of Origin',
  'LGA of Origin', 'Residential Address', 'Alternate Phone', 'NIN',
  'Means of ID Type', 'ID Card Number', 'Blood Group', 'Genotype',
  'Highest Qualification', 'Tax / Pension PIN',
  'Next of Kin Name', 'Next of Kin Relationship', 'Next of Kin Phone',
  'Next of Kin Email', 'Next of Kin Address',
  'Guarantor 1 Name', 'Guarantor 1 Relationship', 'Guarantor 1 Phone',
  'Guarantor 1 Occupation / Workplace', 'Guarantor 1 Address', 'Guarantor 1 ID Type & No',
  'Guarantor 2 Name', 'Guarantor 2 Relationship', 'Guarantor 2 Phone',
  'Guarantor 2 Address & Occupation', 'Staff Photo URL'
];

const HR_PHOTO_HEADERS = [
  'Photo ID', 'Timestamp', 'Employee ID', 'Staff ID', 'Full Name',
  'Department', 'Job Title', 'Photo Type', 'Photo Drive URL', 'Thumbnail URL',
  'Branch / Location Tag', 'Captured By', 'Captured Role', 'Notes'
];

const HR_ATTENDANCE_HEADERS = [
  'Log ID', 'Timestamp', 'Attendance Date', 'Employee ID', 'Employee Name',
  'Department', 'Biometric Machine ID', 'Work Shift', 'Clock In', 'Clock Out',
  'Hours Worked', 'Late Minutes', 'Overtime Hours', 'Status', 'Source / Device', 'Notes'
];

const HR_LEAVE_HEADERS = [
  'Leave ID', 'Timestamp', 'Employee ID', 'Employee Name', 'Department',
  'Leave Type', 'Start Date', 'End Date', 'Days Requested', 'Paid / Unpaid',
  'Relief Officer', 'Reason', 'Approval Status', 'Reviewed By', 'Reviewed At', 'Review Notes'
];

const HR_LOAN_HEADERS = [
  'Loan ID', 'Timestamp', 'Employee ID', 'Employee Name', 'Department',
  'Loan Type', 'Principal (NGN)', 'Interest Rate (%)', 'Total Payable (NGN)',
  'Tenor (Months)', 'Monthly Deduction (NGN)', 'Total Repaid (NGN)',
  'Outstanding Balance (NGN)', 'Start Month', 'Purpose / Guarantor',
  'Approval Status', 'L1 HR Approved By', 'L2 Accounts Disbursed By',
  'Disbursed At', 'Repayment History JSON', 'Notes'
];

const HR_PAYROLL_HEADERS = [
  'Payroll ID', 'Timestamp', 'Pay Period (YYYY-MM)', 'Employee ID', 'Employee Name',
  'Department', 'Job Title', 'Bank Details', 'Basic Salary', 'Housing Allowance',
  'Transport Allowance', 'Other Allowances', 'Overtime / Bonus', 'Gross Pay (NGN)',
  'Absent / Unpaid Days', 'Attendance Deduction', 'Loan Deduction', 'Linked Loan IDs',
  'Tax / PAYE', 'Pension Deduction', 'Other Deductions', 'Total Deductions (NGN)',
  'Net Pay (NGN)', 'Payroll Status', 'Approved By (HR)', 'Paid By (Accounts)', 'Paid At'
];

const EXPENSE_HEADERS = [
  'Expense ID', 'Timestamp', 'Expense Date', 'Account Code', 'Category / Account Name',
  'Department / Unit', 'Vendor / Payee', 'Description', 'Amount (NGN)',
  'Payment Method', 'Payment Account Code', 'Payment Ref / Receipt No', 'Voucher URL',
  'Status', 'Submitted By', 'Submitted Role', 'L1 Approved By', 'L1 Approved At',
  'Paid / Posted By', 'Paid At', 'GL Entry ID', 'Notes'
];

const COA_HEADERS = [
  'Account Code', 'Account Name', 'Account Type', 'Sub-Category',
  'Normal Balance', 'Opening Balance (NGN)', 'Active', 'Notes'
];

const GL_JOURNAL_HEADERS = [
  'Entry ID', 'Timestamp', 'Entry Date', 'Source Module', 'Source Ref ID',
  'Description', 'Total Debit (NGN)', 'Total Credit (NGN)', 'Status',
  'Posted By', 'Posted Role', 'Notes', 'Lines JSON'
];

const CONTROL_FLAG_HEADERS = [
  'Flag ID', 'Timestamp', 'Department', 'Severity', 'Category', 'Ref ID',
  'Title', 'Details / Action Required', 'Assigned Role', 'Status',
  'Raised By', 'Raised Role', 'Resolution Notes', 'Resolved By', 'Resolved At'
];

const TICKET_HEADERS = [
  'Ticket ID', 'Timestamp', 'Channel', 'Category', 'Priority', 'SLA Due At',
  'Customer Name', 'Phone / WhatsApp', 'Email', 'Customer Code', 'Order / Ref ID',
  'Subject', 'Description', 'Evidence URL',
  'Assigned Dept / Role', 'Assigned Staff ID', 'Assigned Staff Name',
  'Status', 'Logged By', 'Logged Role',
  'Resolution Type', 'Root Cause', 'Compensation (NGN)', 'Resolution Notes',
  'Resolved By', 'Resolved At', 'Last Customer Notified At', 'Last Notified Via',
  'CSAT Rating', 'Activity Log JSON'
];

const TICKET_CATEGORY_DEFAULT_ROLE = {
  'Product Quality / Spoilage': 'QAQC',
  'Packaging / Wrapping Defect': 'Packaging',
  'Shortage / Missing Loaves': 'Dispatch',
  'Wrong Order / Mix-Up': 'SalesUnit',
  'Late Pickup / Delivery Delay': 'Dispatch',
  'Payment / Billing / Refund': 'Accounts',
  'Marketer / Field Sales Issue': 'Marketer',
  'Staff Conduct / Service': 'HR',
  'Portal / Login / Technical': 'Admin',
  'General Inquiry / Feedback': 'CustomerService',
};

const TICKET_SLA_HOURS = {
  'Critical': 2,
  'High': 6,
  'Medium': 24,
  'Low': 48,
};


const MAINT_EQUIPMENT_HEADERS = [
  'Equipment ID', 'Equipment Name', 'Category', 'Location / Line',
  'Serial / Model No', 'Status', 'Last Serviced Date', 'Next Service Date',
  'Service Interval (Days)', 'Vendor / Technician Contact', 'Notes', 'Created At', 'Updated At'
];

const MAINT_WO_HEADERS = [
  'Work Order ID', 'Timestamp', 'Reported Date', 'Equipment ID', 'Equipment Name',
  'Location', 'Issue Type', 'Priority', 'Issue Description', 'Photo / Evidence URL',
  'Reported By', 'Reported Role', 'Assigned Technician / Vendor', 'Status',
  'Diagnosis / Root Cause', 'Repair Action Taken', 'Downtime (Hours)',
  'Labor / Vendor Cost (NGN)', 'Spare Parts Cost (NGN)', 'Total Repair Cost (NGN)',
  'Payment Method', 'Approved / Signed Off By', 'Completed At', 'GL Entry ID',
  'Notes', 'Parts Used JSON'
];

const SPARE_PARTS_HEADERS = [
  'Part ID', 'Part Name', 'Category', 'Compatible Equipment', 'Unit',
  'Current Stock', 'Reorder Level (Min)', 'Max / Par Level', 'Unit Cost (NGN)',
  'Stock Value (NGN)', 'Stock Status', 'Storage Bin / Shelf', 'Supplier / Vendor',
  'Last Restocked At', 'Active'
];

const SPARE_PARTS_TXN_HEADERS = [
  'Txn ID', 'Timestamp', 'Business Date', 'Txn Type', 'Part ID', 'Part Name',
  'Unit', 'Quantity', 'Unit Cost (NGN)', 'Total Cost (NGN)', 'Work Order ID',
  'Equipment Name', 'Old Part Returned', 'Technician / Supplier',
  'Stock Before', 'Stock After', 'Logged By', 'Logged Role', 'Notes',
  'Approval Status', 'IC Approved By', 'IC Approved Role', 'IC Approved At',
  'IC Notes', 'Released By (Store Officer)', 'Released At'
];


const CUSTOMER_REGISTER_HEADERS = [
  'Customer Code', 'Registration Date', 'Customer Type', 'Sales Representative',
  'Business / Shop Name', 'Owner / Contact Person', 'Business Reg. No.', 'Phone Number',
  'Alternative Phone', 'Email Address', 'Business Address', 'Town / Community',
  'LGA', 'State', 'Landmark / GPS Address', 'Years in Business',
  'Type of Outlet', 'Other Outlet (Specify)', 'Est. Daily / Weekly Sales (NGN)', 'Main Products Sold',
  'No. of Sales Outlets', 'Preferred Order / Delivery Days', 'Preferred Order Method',
  'Normal Loaf', 'Wheat Loaf', 'Mix Fruit', 'Small', 'Large', 'Xtra Large', 'Mini', 'Delight', 'Crown',
  'Est. Qty per Order', 'Est. Orders / Week', 'Expected Monthly Volume', 'Preferred Pack / Quantity',
  'Payment Method', 'Payment Terms Requested', 'Delivery Required', 'Delivery Address (if different)',
  'Person to Receive Orders', 'Receiver Phone No.',
  'Ref 1: Name', 'Ref 1: Phone', 'Ref 1: Business / Relationship', 'Ref 1: Address',
  'Ref 2: Name', 'Ref 2: Phone', 'Ref 2: Business / Relationship', 'Ref 2: Address',
  'Valid ID Attached', 'Business Reg. Doc', 'Proof of Address', 'Other Documents',
  'Declaration Signed', 'Signatory Name', 'Declaration Date', 'Business Stamp Applied',
  'Approval Status', 'Category Approved', 'Assigned Sales Rep', 'Territory / Route',
  'Credit Facility', 'Approved Credit Limit (NGN)', 'Price Category', 'Reviewed By',
  'Approval Date', 'Management Approval',
  'Documents Drive URL', 'Portal Synced', 'Logged By', 'Logged Role', 'Created At', 'Updated At', 'Customer Photo URL'
];

const CUSTOMER_PHOTO_HEADERS = [
  'Photo ID', 'Timestamp', 'Customer Code', 'Business / Shop Name', 'Owner / Contact Person',
  'Phone Number', 'Photo Type', 'Photo Drive URL', 'Thumbnail URL',
  'GPS / Location Tag', 'Captured By', 'Captured Role', 'Notes'
];


const HELP_DESK_HEADERS = [
  'Ticket ID', 'Timestamp', 'Desk Type', 'Category', 'Priority', 'SLA Due At',
  'Subject', 'Description', 'Location / Workstation / Equipment', 'Equipment ID',
  'Evidence URL', 'Reporter Staff ID', 'Reporter Name', 'Reporter Role',
  'Reporter Contact', 'Status', 'Assigned Technician', 'Assigned Role',
  'Linked Work Order ID', 'Resolution Summary', 'Root Cause',
  'Resolved By', 'Resolved At', 'Staff Rating (1-5)', 'Activity Log JSON'
];

const REGISTERED_DEVICE_HEADERS = [
  'Device ID', 'Account Type', 'Account ID', 'Account Name', 'Account Role',
  'Device Name', 'Browser', 'Operating System', 'Device Type', 'Screen / Timezone',
  'Fingerprint Hash', 'Status', 'OTP Verified At', 'Registered At', 'Last Seen At', 'Login Count'
];

const BACKUP_LOG_HEADERS = [
  'Backup ID', 'Timestamp', 'Trigger Type', 'Format', 'Sheets Count',
  'Total Rows', 'File Size (KB)', 'SHA-256 Checksum', 'Google Drive URL',
  'Host Email Assigned', 'Email Delivered', 'External System Status',
  'Status', 'Triggered By', 'Notes'
];

const DEFAULT_MAINT_EQUIPMENT_SEED = [
  ['EQP-001', 'Rotary Oven 1', 'Ovens & Baking', 'Baking Hall — Line 1', 'ROT-100A', 'Operational', '', '', 90, 'Bakery Oven Tech', 'Primary rotary rack oven', '', ''],
  ['EQP-002', 'Deck Oven 2 (Electric/Gas)', 'Ovens & Baking', 'Baking Hall — Line 2', 'DCK-200B', 'Operational', '', '', 90, 'Bakery Oven Tech', '3-deck baking oven', '', ''],
  ['EQP-003', 'Spiral Mixer 1 (200kg)', 'Mixing & Dough', 'Mixing Unit', 'SPX-200', 'Operational', '', '', 60, 'Industrial Mixer Support', 'Main heavy-duty dough mixer', '', ''],
  ['EQP-004', 'Spiral Mixer 2 (120kg)', 'Mixing & Dough', 'Mixing Unit', 'SPX-120', 'Operational', '', '', 60, 'Industrial Mixer Support', 'Secondary dough mixer', '', ''],
  ['EQP-005', 'Dough Divider & Moulder', 'Mixing & Dough', 'Mixing / Forming Line', 'DDM-45', 'Operational', '', '', 60, 'Bakery Tech', 'Dough scaling & moulding unit', '', ''],
  ['EQP-006', 'Automatic Bread Slicer', 'Packaging & Slicing', 'Packaging Line 2', 'BSL-32', 'Operational', '', '', 45, 'Packaging Tech', 'High-speed loaf slicer', '', ''],
  ['EQP-007', 'Nylon Sealing & Wrapping Machine', 'Packaging & Slicing', 'Packaging Line 1', 'SWM-18', 'Operational', '', '', 45, 'Packaging Tech', 'Heat impulse sealer', '', ''],
  ['EQP-008', 'Diesel Generator (100kVA)', 'Power & Generator', 'Power House', 'GEN-100KVA', 'Operational', '', '', 30, 'Generator Service Eng.', 'Main backup power plant', '', ''],
  ['EQP-009', 'Bakery Delivery Van 1', 'Vehicles & Logistics', 'Dispatch Bay', 'VAN-01', 'Operational', '', '', 90, 'Fleet Mechanic', 'Wholesale delivery van', '', ''],
];

const DEFAULT_SPARE_PARTS_SEED = [
  ['PRT-001', 'Oven Heating Element (3kW)', 'Oven & Heating', 'Rotary Oven 1, Deck Oven 2', 'Piece', 4, 2, 10, 18500, 74000, 'Healthy', 'Maint Shelf A1', 'Industrial Bakery Parts Ltd', '', 'TRUE'],
  ['PRT-002', 'Digital Oven Thermostat / Temp Controller', 'Electrical & Controls', 'Rotary Oven 1, Deck Oven 2', 'Piece', 2, 2, 6, 24000, 48000, 'Low Stock', 'Maint Shelf A2', 'Industrial Bakery Parts Ltd', '', 'TRUE'],
  ['PRT-003', 'Spiral Mixer Heavy-Duty Drive Belt', 'Mixer & Mechanical', 'Spiral Mixer 1, Spiral Mixer 2', 'Piece', 5, 3, 12, 9500, 47500, 'Healthy', 'Maint Shelf B1', 'Apex Mechanical Supplies', '', 'TRUE'],
  ['PRT-004', 'Bread Slicer Blade Set (Stainless)', 'Slicer & Packaging', 'Automatic Bread Slicer', 'Set', 2, 2, 6, 32000, 64000, 'Low Stock', 'Maint Shelf B2', 'Bakery Blades NG', '', 'TRUE'],
  ['PRT-005', 'Sealing Machine Teflon Tape Roll', 'Slicer & Packaging', 'Nylon Sealing Machine', 'Roll', 6, 3, 15, 6500, 39000, 'Healthy', 'Maint Shelf B3', 'Packaging Spares Hub', '', 'TRUE'],
  ['PRT-006', '32A Industrial Contactor / Relay Switch', 'Electrical & Controls', 'Ovens, Spiral Mixers', 'Piece', 3, 2, 8, 14000, 42000, 'Healthy', 'Maint Shelf C1', 'PowerTech Electricals', '', 'TRUE'],
  ['PRT-007', 'Generator Oil & Fuel Filter Kit (100kVA)', 'Generator & Power', 'Diesel Generator (100kVA)', 'Kit', 2, 2, 6, 28000, 56000, 'Low Stock', 'Power House Bin 1', 'GenParts Nigeria', '', 'TRUE'],
  ['PRT-008', 'Food-Grade Bearing Grease Cartridge', 'Mixer & Mechanical', 'Mixers, Divider, Oven Racks', 'Tube', 6, 3, 12, 7500, 45000, 'Healthy', 'Maint Shelf C2', 'Apex Mechanical Supplies', '', 'TRUE'],
  ['PRT-009', 'High-Temp Oven Rack Caster Wheel', 'Oven & Heating', 'Rotary Oven 1 Racks', 'Piece', 8, 4, 16, 8500, 68000, 'Healthy', 'Maint Shelf A3', 'Industrial Bakery Parts Ltd', '', 'TRUE'],
];

const DEFAULT_COA_SEED = [
  // Assets (1xxx)
  ['1010', 'Cash on Hand / Cashier Till', 'Asset', 'Current Asset', 'Debit', 0, 'TRUE', 'Cashier counter cash balance'],
  ['1020', 'Bank Account — Main Operating', 'Asset', 'Current Asset', 'Debit', 0, 'TRUE', 'Primary business bank account'],
  ['1030', 'Petty Cash Imprest', 'Asset', 'Current Asset', 'Debit', 0, 'TRUE', 'Small daily operational cash fund'],
  ['1110', 'Accounts Receivable — Customers & Marketers', 'Asset', 'Current Asset', 'Debit', 0, 'TRUE', 'Unpaid customer/marketer credit balances'],
  ['1120', 'Staff Loans & Salary Advances Receivable', 'Asset', 'Current Asset', 'Debit', 0, 'TRUE', 'Outstanding staff loans from HR module'],
  ['1210', 'Raw Materials Inventory', 'Asset', 'Current Asset', 'Debit', 0, 'TRUE', 'Flour, sugar, butter, yeast & store stock'],
  ['1220', 'Finished Goods Inventory', 'Asset', 'Current Asset', 'Debit', 0, 'TRUE', 'Wrapped baked bread held in FG Store'],
  ['1510', 'Bakery Ovens, Mixers & Machinery', 'Asset', 'Fixed Asset', 'Debit', 0, 'TRUE', 'Rotary/deck ovens, spiral mixers & plant'],
  ['1520', 'Delivery Vehicles & Equipment', 'Asset', 'Fixed Asset', 'Debit', 0, 'TRUE', 'Vans, crates, generator & office equipment'],
  ['1590', 'Accumulated Depreciation', 'Asset', 'Fixed Asset', 'Credit', 0, 'TRUE', 'Contra-asset for depreciation'],
  // Liabilities (2xxx)
  ['2010', 'Accounts Payable — Suppliers', 'Liability', 'Current Liability', 'Credit', 0, 'TRUE', 'Amounts owed to flour/raw material vendors'],
  ['2020', 'Accrued Salaries & Wages Payable', 'Liability', 'Current Liability', 'Credit', 0, 'TRUE', 'Unpaid staff payroll accruals'],
  ['2030', 'PAYE Tax & Pension Payable', 'Liability', 'Current Liability', 'Credit', 0, 'TRUE', 'Statutory payroll deductions to remit'],
  ['2040', 'Customer Deposits & Prepayments', 'Liability', 'Current Liability', 'Credit', 0, 'TRUE', 'Advance deposits for unfulfilled orders'],
  ['2110', 'Bank Loans & Long-Term Borrowings', 'Liability', 'Long-Term Liability', 'Credit', 0, 'TRUE', 'Long-term financing facilities'],
  // Equity (3xxx)
  ['3010', "Owner's Capital / Share Capital", 'Equity', 'Equity', 'Credit', 0, 'TRUE', 'Capital invested into Finger Chops Ventures'],
  ['3020', 'Retained Earnings', 'Equity', 'Equity', 'Credit', 0, 'TRUE', 'Accumulated prior-period profits'],
  ['3030', "Owner's Drawings / Distributions", 'Equity', 'Equity', 'Debit', 0, 'TRUE', 'Contra-equity drawings by owner'],
  // Income / Revenue (4xxx)
  ['4010', 'Wholesale Online Bread Sales', 'Income', 'Operating Revenue', 'Credit', 0, 'TRUE', 'Verified wholesale online portal orders'],
  ['4020', 'Sales Unit Counter & Walk-In Sales', 'Income', 'Operating Revenue', 'Credit', 0, 'TRUE', 'Cashier-confirmed Sales Unit customer sales'],
  ['4030', 'Field Marketer Bread Sales', 'Income', 'Operating Revenue', 'Credit', 0, 'TRUE', 'Settled field marketer sales & credit releases'],
  ['4040', 'Non-Perfect Sellable Bread Sales', 'Income', 'Operating Revenue', 'Credit', 0, 'TRUE', 'Discounted Grade B sellable bread revenue'],
  ['4090', 'Other Operating Income', 'Income', 'Other Income', 'Credit', 0, 'TRUE', 'Scrap/sack sales and miscellaneous income'],
  // Cost of Goods Sold (5xxx)
  ['5010', 'Direct Raw Materials & Flour Consumed', 'COGS', 'Cost of Sales', 'Debit', 0, 'TRUE', 'Flour, sugar, yeast & ingredients issued to production'],
  ['5020', 'Packaging, Wrapping & Nylon Cost', 'COGS', 'Cost of Sales', 'Debit', 0, 'TRUE', 'Bread bags, wrappers, seals & tape'],
  ['5030', 'Baking Spoilage & Damaged Bread Cost', 'COGS', 'Cost of Sales', 'Debit', 0, 'TRUE', 'QA/QC rejected or burnt bread loss'],
  // Operating Expenses (6xxx)
  ['6010', 'Salaries, Wages & Staff Allowances', 'Expense', 'Operating Expense', 'Debit', 0, 'TRUE', 'Monthly payroll gross salaries & overtime'],
  ['6020', 'Diesel, Oven Gas & Generator Fuel', 'Expense', 'Operating Expense', 'Debit', 0, 'TRUE', 'Bakery oven fuel, LPG/diesel & power generation'],
  ['6030', 'Electricity & Water Utilities', 'Expense', 'Operating Expense', 'Debit', 0, 'TRUE', 'PHCN/Disco electricity bills & water'],
  ['6040', 'Bakery Equipment Maintenance & Repairs', 'Expense', 'Operating Expense', 'Debit', 0, 'TRUE', 'Oven, mixer, slicer & generator servicing'],
  ['6050', 'Delivery, Fuel & Transport Logistics', 'Expense', 'Operating Expense', 'Debit', 0, 'TRUE', 'Vehicle fuel, dispatch transport & haulage'],
  ['6060', 'Rent & Premises Expenses', 'Expense', 'Operating Expense', 'Debit', 0, 'TRUE', 'Bakery building & depot rentals'],
  ['6070', 'Marketing, Commissions & Admin Expenses', 'Expense', 'Operating Expense', 'Debit', 0, 'TRUE', 'Promotions, airtime, internet & stationery'],
  ['6080', 'Staff Welfare, Uniforms & Hygiene', 'Expense', 'Operating Expense', 'Debit', 0, 'TRUE', 'Sanitation supplies, aprons & staff welfare'],
  ['6090', 'Bank Charges & Miscellaneous Expenses', 'Expense', 'Operating Expense', 'Debit', 0, 'TRUE', 'Transfer fees, POS charges & sundry expenses'],
];

const DEFAULT_ONBOARDING_CHECKLIST = [
  { key: 'offer_signed', label: 'Employment Offer & Contract Signed', done: false },
  { key: 'guarantor_verified', label: 'Guarantor Form & Valid ID Verified', done: false },
  { key: 'biometric_enrolled', label: 'Biometric Attendance Machine Enrolled', done: false },
  { key: 'portal_credentials', label: 'Portal Account & MFA Activated', done: false },
  { key: 'safety_induction', label: 'Bakery Hygiene & Safety Induction Completed', done: false },
  { key: 'bank_verified', label: 'Salary Bank Account Details Verified', done: false },
];

const DEFAULT_OFFBOARDING_CHECKLIST = [
  { key: 'exit_interview', label: 'Exit Interview & Handover Note Completed', done: false },
  { key: 'uniform_id_returned', label: 'Staff ID Card & Uniforms Returned', done: false },
  { key: 'assets_cleared', label: 'Company Tools / Keys / Stock Cleared', done: false },
  { key: 'loan_cleared', label: 'Staff Loan / Salary Advance Balance Settled', done: false },
  { key: 'final_pay', label: 'Final Payroll / Severance Computed', done: false },
  { key: 'access_revoked', label: 'Biometric Machine & Portal Access Deactivated', done: false },
];

const HR_SHIFT_TIMES = {
  'Morning Shift (07:00 - 15:00)': { startMin: 7 * 60, endMin: 15 * 60, standardHrs: 8 },
  'Office Shift (08:00 - 17:00)': { startMin: 8 * 60, endMin: 17 * 60, standardHrs: 9 },
  'Afternoon Shift (14:00 - 22:00)': { startMin: 14 * 60, endMin: 22 * 60, standardHrs: 8 },
  'Night Shift (22:00 - 06:00)': { startMin: 22 * 60, endMin: 6 * 60, standardHrs: 8 },
};

const SETTINGS_HEADERS = ['Key', 'Value'];
const AUDIT_HEADERS = ['Timestamp', 'Actor', 'Role', 'Action', 'Details'];

const DEFAULT_PRODUCTS_SEED = [
  ['mini-bread', 'Fingerchops Mini Bread (Wholesale)', 290, 'Top Seller', 'loaf', 'TRUE'],
  ['delight', 'Delight Bread (Wholesale)', 300, 'Popular', 'loaf', 'TRUE'],
  ['crown-delight', 'Crown Delight Bread (Wholesale)', 400, 'Popular', 'loaf', 'TRUE'],
  ['small-large', 'Small Large Bread (Wholesale)', 600, 'Standard', 'loaf', 'TRUE'],
  ['normal-large', 'Normal Large Bread (Wholesale)', 1080, 'Standard', 'loaf', 'TRUE'],
  ['wheat', 'Wheat Bread (Wholesale)', 1150, 'Specialty', 'loaf', 'TRUE'],
  ['economy', 'Economy Loaf (Wholesale)', 1400, 'Value', 'loaf', 'TRUE'],
  ['extra-large', 'Extra Large Bread (Wholesale)', 1620, 'Top Revenue', 'loaf', 'TRUE'],
  ['mixed-fruit', 'Mixed Fruit Bread (Wholesale)', 1680, 'Premium', 'loaf', 'TRUE'],
];

const DEFAULT_SETTINGS_SEED = [
  ['businessName', 'Finger Chops Ventures'],
  ['bankName', 'UPDATE BANK NAME IN SETTINGS'],
  ['accountName', 'Finger Chops Ventures'],
  ['accountNumber', '0000000000'],
  ['dispatchWhatsApp', '2348000000000'],
  ['pickupLocation', 'Finger Chops Bakery Dispatch Bay'],
  ['customerAccessMode', 'registered_only'],
  ['staffMfaRequired', 'TRUE'],
  ['customerMfaRequired', 'TRUE'],
  ['deviceRegistrationRequired', 'TRUE'],
  ['salesPoints', 'Main Bakery Sales Point, Outside Sales Bay, Depot / Branch'],
  ['storeLocations', 'Main Dry Store, Cool Store, Packaging Store, Fuel & Utility Store'],
  ['ovens', 'Oven 1 (Rotary), Oven 2 (Deck), Oven 3 (Gas Deck)'],
  ['mixerMachines', 'Spiral Mixer 1 (200kg), Spiral Mixer 2 (120kg), Dough Mixer 3 (80kg)'],
  ['packagingLines', 'Packaging Line 1 (Wrapping), Packaging Line 2 (Slicing & Bagging)'],
  ['nonPerfectDiscountPct', '20'],
  ['expiryAlertDays', '30'],
  ['hrDepartments', 'Production / Baking, Pre-Mix Unit, Store & Inventory, Dispatch & Logistics, Marketing & Sales, Accounts & Finance, HR & Admin, Security & Maintenance'],
  ['hrLateGraceMins', '15'],
  ['hrWorkingDaysMonth', '26'],
  ['hrOvertimeRatePerHour', '1000'],
];

// ============================================================================
// CRYPTOGRAPHY: SALTED SHA-256 HASHING + RFC 6238 TOTP (AUTHENTICATOR APP)
// ============================================================================

function getHashPepper_() {
  const props = PropertiesService.getScriptProperties();
  let pepper = props.getProperty('HASH_PEPPER');
  if (!pepper) {
    pepper = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    props.setProperty('HASH_PEPPER', pepper);
  }
  return pepper;
}

function bytesToHex_(bytes) {
  return bytes.map(b => ('0' + ((b < 0 ? b + 256 : b)).toString(16)).slice(-2)).join('');
}

function isHashedPin_(storedVal) {
  return String(storedVal || '').indexOf(HASH_PREFIX) === 0;
}

function constantTimeEqual_(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  const maxLen = Math.max(s1.length, s2.length);
  let diff = s1.length ^ s2.length;
  for (let i = 0; i < maxLen; i++) {
    const c1 = i < s1.length ? s1.charCodeAt(i) : 0;
    const c2 = i < s2.length ? s2.charCodeAt(i) : 0;
    diff |= (c1 ^ c2);
  }
  return diff === 0;
}

function computePinHash_(plain, salt, rounds) {
  const pepper = getHashPepper_();
  const cleanPlain = String(plain || '').trim();
  const iter = Number(rounds) || HASH_ROUNDS;
  let digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    `${salt}:${pepper}:${cleanPlain}`,
    Utilities.Charset.UTF_8
  );
  let hex = bytesToHex_(digest);
  for (let r = 1; r < iter; r++) {
    digest = Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      `${hex}:${salt}:${pepper}`,
      Utilities.Charset.UTF_8
    );
    hex = bytesToHex_(digest);
  }
  return `${HASH_PREFIX}${iter}$${salt}$${hex}`;
}

function hashSecret_(plain) {
  const clean = String(plain || '').trim();
  if (!clean) return '';
  if (isHashedPin_(clean)) return clean;
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  return computePinHash_(clean, salt, HASH_ROUNDS);
}

function verifySecret_(plain, stored) {
  const cleanPlain = String(plain || '').trim();
  const cleanStored = String(stored || '').trim();
  if (!cleanPlain || !cleanStored) return { valid: false, needsUpgrade: false };
  if (isHashedPin_(cleanStored)) {
    const parts = cleanStored.split('$');
    if (parts.length !== 4) return { valid: false, needsUpgrade: false };
    const rounds = Number(parts[1]) || HASH_ROUNDS;
    const salt = parts[2];
    const recomputed = computePinHash_(cleanPlain, salt, rounds);
    return { valid: constantTimeEqual_(recomputed, cleanStored), needsUpgrade: false };
  }
  const valid = constantTimeEqual_(cleanPlain, cleanStored);
  return { valid, needsUpgrade: valid };
}

// --- RFC 6238 TOTP (Compatible with Google Authenticator, Microsoft Authenticator, Authy) ---
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function generateBase32Secret_(len) {
  const length = len || 20;
  // Derive high-entropy random bytes using SHA-256 over UUIDs + timestamp
  const seed = Utilities.getUuid() + ':' + Utilities.getUuid() + ':' + Date.now();
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed, Utilities.Charset.UTF_8);
  let out = '';
  for (let i = 0; i < length; i++) {
    const unsigned = bytes[i % bytes.length] < 0 ? bytes[i % bytes.length] + 256 : bytes[i % bytes.length];
    out += BASE32_ALPHABET.charAt(unsigned % 32);
  }
  return out;
}

function base32ToSignedBytes_(b32) {
  const clean = String(b32 || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean.charAt(i));
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      const b = (value >> bits) & 0xFF;
      out.push(b > 127 ? b - 256 : b); // Signed byte required by GAS Utilities.computeHmacSignature
    }
  }
  return out;
}

function generateTotpAtStep_(secretB32, step) {
  const keyBytes = base32ToSignedBytes_(secretB32);
  const high = Math.floor(step / 4294967296);
  const low = step % 4294967296;
  const rawCounter = [
    (high >>> 24) & 0xFF, (high >>> 16) & 0xFF, (high >>> 8) & 0xFF, high & 0xFF,
    (low >>> 24) & 0xFF, (low >>> 16) & 0xFF, (low >>> 8) & 0xFF, low & 0xFF,
  ];
  const counterBytes = rawCounter.map(b => (b > 127 ? b - 256 : b));
  const hmac = Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_1, counterBytes, keyBytes);
  const uHmac = hmac.map(b => (b < 0 ? b + 256 : b));
  const offset = uHmac[uHmac.length - 1] & 0x0F;
  const binary =
    ((uHmac[offset] & 0x7F) << 24) |
    ((uHmac[offset + 1] & 0xFF) << 16) |
    ((uHmac[offset + 2] & 0xFF) << 8) |
    (uHmac[offset + 3] & 0xFF);
  return ('000000' + (binary % 1000000)).slice(-6);
}

function verifyTotpCode_(secretB32, code, replayKey) {
  const cleanCode = String(code || '').replace(/\D/g, '');
  if (cleanCode.length !== 6) return false;
  const currentStep = Math.floor(Date.now() / 1000 / 30);
  const cache = CacheService.getScriptCache();
  for (let delta = -1; delta <= 1; delta++) {
    const step = currentStep + delta;
    const expected = generateTotpAtStep_(secretB32, step);
    if (constantTimeEqual_(cleanCode, expected)) {
      if (replayKey) {
        const usedKey = `TOTP_USED_${replayKey}_${step}`;
        if (cache.get(usedKey)) return false; // Prevent replay within 30s step
        cache.put(usedKey, '1', 90);
      }
      return true;
    }
  }
  return false;
}

function buildOtpAuthUri_(issuer, accountLabel, secretB32) {
  const iss = encodeURIComponent(issuer || 'Finger Chops Ventures');
  const lbl = encodeURIComponent(`${issuer || 'Finger Chops'}:${accountLabel}`);
  return `otpauth://totp/${lbl}?secret=${secretB32}&issuer=${iss}&algorithm=SHA1&digits=6&period=30`;
}


// ============================================================================
// WEB DEVELOPER SUBSCRIPTION & CRYPTOGRAPHIC LICENSE KEY ENGINE (HMAC-SHA256)
// ============================================================================

const LICENSE_KEY_PREFIX = 'FCV1-';
const LICENSE_WARN_DAYS = 30;

function getLicenseMasterSecret_() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('LICENSE_MASTER_SECRET');
  if (!secret) {
    secret = 'FCVDEV-' + Utilities.getUuid().replace(/-/g, '').slice(0, 24).toUpperCase();
    props.setProperty('LICENSE_MASTER_SECRET', secret);
  }
  return secret;
}

function base64UrlEncode_(str) {
  return Utilities.base64EncodeWebSafe(Utilities.newBlob(String(str || ''), 'text/plain').getBytes()).replace(/=+$/, '');
}

function base64UrlDecode_(b64) {
  let s = String(b64 || '').replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4 !== 0) s += '=';
  return Utilities.newBlob(Utilities.base64Decode(s)).getDataAsString('UTF-8');
}

function signLicensePayload_(payloadB64, secret) {
  const sigBytes = Utilities.computeHmacSha256Signature(String(payloadB64), String(secret));
  return bytesToHex_(sigBytes).slice(0, 24).toUpperCase();
}

function createSignedLicenseKey_(opts) {
  const secret = getLicenseMasterSecret_();
  const todayIso = new Date().toISOString().slice(0, 10);
  let expiryDate = String((opts && opts.expiryDate) || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
    const yrs = Math.max(1, Number((opts && opts.durationYears) || 1));
    expiryDate = addDaysIso_(todayIso, Math.round(yrs * 365));
  }
  const settings = readSettingsMap_();
  const payloadObj = {
    v: 1,
    exp: expiryDate,
    iss: todayIso,
    plan: String((opts && opts.planName) || '1-Year Annual Subscription').trim().slice(0, 60),
    client: String((opts && opts.clientName) || settings.businessName || 'Finger Chops Ventures').trim().slice(0, 60),
    dev: String((opts && opts.developerContact) || 'Contact Web Developer for Renewal').trim().slice(0, 80),
  };
  const payloadB64 = base64UrlEncode_(JSON.stringify(payloadObj));
  const sig = signLicensePayload_(payloadB64, secret);
  return {
    licenseKey: `${LICENSE_KEY_PREFIX}${payloadB64}.${sig}`,
    payload: payloadObj,
  };
}

function saveLicenseKeyToSettings_(licenseKey) {
  const sheet = getSettingsSheet_();
  const lr = sheet.getLastRow();
  const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, 2).getValues() : [];
  let foundRow = -1;
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === 'licenseKey') {
      foundRow = i + 2;
      break;
    }
  }
  if (foundRow > -1) sheet.getRange(foundRow, 2).setValue(String(licenseKey).trim());
  else sheet.appendRow(['licenseKey', String(licenseKey).trim()]);
  PropertiesService.getScriptProperties().setProperty('ACTIVE_LICENSE_KEY', String(licenseKey).trim());
}

function verifyLicenseKeyString_(rawKey) {
  const key = String(rawKey || '').trim();
  if (!key) {
    return {
      valid: false,
      status: 'UNLICENSED',
      message: 'No active License Key found. Enter a valid License Key from the Web Developer to activate this application.',
      expiryDate: '',
      issuedDate: '',
      daysRemaining: 0,
      planName: 'Unlicensed',
      clientName: '',
      developerContact: 'Contact Web Developer for License Activation',
      maskedKey: '',
    };
  }
  if (key.indexOf(LICENSE_KEY_PREFIX) !== 0) {
    return {
      valid: false,
      status: 'INVALID',
      message: 'Invalid License Key format. Please enter a signed FCV1-... license key issued by the Web Developer.',
      expiryDate: '',
      issuedDate: '',
      daysRemaining: 0,
      planName: 'Invalid Key',
      clientName: '',
      developerContact: 'Contact Web Developer for a valid License Key',
      maskedKey: key.slice(0, 10) + '...',
    };
  }
  const body = key.slice(LICENSE_KEY_PREFIX.length);
  const dotIdx = body.lastIndexOf('.');
  if (dotIdx <= 0) {
    return {
      valid: false,
      status: 'INVALID',
      message: 'Malformed License Key signature.',
      expiryDate: '',
      issuedDate: '',
      daysRemaining: 0,
      planName: 'Invalid Key',
      clientName: '',
      developerContact: 'Contact Web Developer for a valid License Key',
      maskedKey: key.slice(0, 10) + '...',
    };
  }
  const payloadB64 = body.slice(0, dotIdx);
  const providedSig = body.slice(dotIdx + 1).toUpperCase();
  const secret = getLicenseMasterSecret_();
  const expectedSig = signLicensePayload_(payloadB64, secret);
  if (!constantTimeEqual_(providedSig, expectedSig)) {
    return {
      valid: false,
      status: 'INVALID',
      message: 'License Key signature verification failed (key tampered or issued for a different deployment).',
      expiryDate: '',
      issuedDate: '',
      daysRemaining: 0,
      planName: 'Tampered / Invalid',
      clientName: '',
      developerContact: 'Contact Web Developer for a valid License Key',
      maskedKey: key.slice(0, 10) + '...' + key.slice(-6),
    };
  }
  let data = null;
  try {
    data = JSON.parse(base64UrlDecode_(payloadB64));
  } catch (e) {
    return {
      valid: false,
      status: 'INVALID',
      message: 'Unable to decode License Key payload.',
      expiryDate: '',
      issuedDate: '',
      daysRemaining: 0,
      planName: 'Invalid Key',
      clientName: '',
      developerContact: 'Contact Web Developer',
      maskedKey: key.slice(0, 10) + '...',
    };
  }
  const exp = String(data.exp || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(exp)) {
    return {
      valid: false,
      status: 'INVALID',
      message: 'License Key does not contain a valid expiration date.',
      expiryDate: '',
      issuedDate: String(data.iss || ''),
      daysRemaining: 0,
      planName: String(data.plan || ''),
      clientName: String(data.client || ''),
      developerContact: String(data.dev || 'Contact Web Developer'),
      maskedKey: key.slice(0, 12) + '...' + key.slice(-6),
    };
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const expMs = new Date(exp + 'T23:59:59Z').getTime();
  const nowMs = new Date(todayIso + 'T00:00:00Z').getTime();
  const daysRemaining = Math.floor((expMs - nowMs) / 86400000);
  const maskedKey = key.slice(0, 12) + '••••••' + key.slice(-6);

  if (exp < todayIso) {
    return {
      valid: false,
      status: 'EXPIRED',
      message: `Your application subscription expired on ${exp}. Please enter a new License Key from the Web Developer to continue.`,
      expiryDate: exp,
      issuedDate: String(data.iss || ''),
      daysRemaining: daysRemaining,
      planName: String(data.plan || 'Annual Subscription'),
      clientName: String(data.client || ''),
      developerContact: String(data.dev || 'Contact Web Developer for Renewal'),
      maskedKey,
    };
  }

  const status = daysRemaining <= LICENSE_WARN_DAYS ? 'EXPIRING_SOON' : 'ACTIVE';
  return {
    valid: true,
    status,
    message: status === 'EXPIRING_SOON'
      ? `Subscription expires in ${daysRemaining} day(s) on ${exp}. Contact the Web Developer to renew.`
      : `Active subscription valid until ${exp} (${daysRemaining} day(s) remaining).`,
    expiryDate: exp,
    issuedDate: String(data.iss || ''),
    daysRemaining,
    planName: String(data.plan || '1-Year Annual Subscription'),
    clientName: String(data.client || ''),
    developerContact: String(data.dev || 'Contact Web Developer for Renewal'),
    maskedKey,
  };
}

function verifyAppLicense_() {
  const settings = readSettingsMap_();
  const storedKey = String(settings.licenseKey || PropertiesService.getScriptProperties().getProperty('ACTIVE_LICENSE_KEY') || '').trim();
  return verifyLicenseKeyString_(storedKey);
}

/**
 * DEVELOPER ONE-CLICK SETUP:
 * Run this function ONCE from the Apps Script toolbar to initialize a signed
 * 1-Year (365-day) Subscription License Key and activate it immediately.
 * Check View -> Logs (or Execution Log) to copy your Developer Master Secret & License Key.
 */
function setupOneYearLicense() {
  const secret = getLicenseMasterSecret_();
  const res = createSignedLicenseKey_({
    durationYears: 1,
    planName: '1-Year Annual Subscription',
    clientName: (readSettingsMap_().businessName || 'Finger Chops Ventures'),
    developerContact: 'Contact Web Developer to Renew Subscription',
  });
  saveLicenseKeyToSettings_(res.licenseKey);
  logAudit_('Web Developer', 'Developer', 'LICENSE_INITIALIZED', `Activated 1-Year Subscription expiring ${res.payload.exp}`);
  Logger.log('==============================================================');
  Logger.log('FINGER CHOPS VENTURES — 1-YEAR LICENSE ACTIVATED SUCCESSFULLY');
  Logger.log('Expiry Date      : ' + res.payload.exp);
  Logger.log('License Key      : ' + res.licenseKey);
  Logger.log('Developer Secret : ' + secret);
  Logger.log('(Keep Developer Secret private! Use it in Admin -> License & Subscription to issue renewal keys.)');
  Logger.log('==============================================================');
  return res.licenseKey;
}

/**
 * DEVELOPER HELPER: Generate a custom-expiry License Key (does NOT overwrite current key until activated).
 * Edit EXPIRY_DATE below and run from Apps Script toolbar to generate a renewal key for the client.
 */
function generateCustomExpiryLicenseKey() {
  const EXPIRY_DATE = addDaysIso_(new Date().toISOString().slice(0, 10), 365); // e.g. '2027-12-31'
  const PLAN_NAME = '1-Year Annual Subscription';
  const DEVELOPER_CONTACT = 'Contact Web Developer to Renew Subscription';
  const res = createSignedLicenseKey_({
    expiryDate: EXPIRY_DATE,
    planName: PLAN_NAME,
    developerContact: DEVELOPER_CONTACT,
  });
  Logger.log('Generated License Key (Expires ' + res.payload.exp + '):');
  Logger.log(res.licenseKey);
  return res.licenseKey;
}

// ============================================================================
// ONE-TIME MIGRATION & SETUP FUNCTIONS
// ============================================================================

function ensureSheetColumns_(sheet, expectedHeaders) {
  const existingCols = sheet.getLastColumn();
  if (existingCols < expectedHeaders.length) {
    const addedCount = expectedHeaders.length - existingCols;
    const newHeaders = expectedHeaders.slice(existingCols);
    const range = sheet.getRange(1, existingCols + 1, 1, addedCount);
    range.setValues([newHeaders]).setFontWeight('bold').setBackground('#1B365D').setFontColor('#FFFFFF');
  }
}

/**
 * Run this function ONCE from the Apps Script editor to upgrade existing sheets
 * with MFA & First-Login Password Change columns and encrypt any plaintext PINs.
 */
function upgradeSecurityColumns() {
  getHashPepper_();
  const staffSheet = getStaffSheet_();
  ensureSheetColumns_(staffSheet, STAFF_HEADERS);
  const custSheet = getCustomersSheet_();
  ensureSheetColumns_(custSheet, CUSTOMER_HEADERS);

  // Backfill default security flags on existing Staff_Users rows
  const sLast = staffSheet.getLastRow();
  if (sLast > 1) {
    const rows = staffSheet.getRange(2, 1, sLast - 1, STAFF_HEADERS.length).getValues();
    for (let i = 0; i < rows.length; i++) {
      const rIdx = i + 2;
      const mfaEnabled = String(rows[i][10] || '').trim();
      const mfaMethod = String(rows[i][11] || '').trim();
      const mustChange = String(rows[i][13] || '').trim();
      if (!mfaEnabled) staffSheet.getRange(rIdx, 11).setValue('TRUE');
      if (!mfaMethod) staffSheet.getRange(rIdx, 12).setValue('Auto');
      if (!mustChange) staffSheet.getRange(rIdx, 14).setValue('TRUE');
    }
  }

  // Backfill default security flags on existing Customers rows
  const cLast = custSheet.getLastRow();
  if (cLast > 1) {
    const rows = custSheet.getRange(2, 1, cLast - 1, CUSTOMER_HEADERS.length).getValues();
    for (let i = 0; i < rows.length; i++) {
      const rIdx = i + 2;
      const mfaEnabled = String(rows[i][8] || '').trim();
      const mfaMethod = String(rows[i][9] || '').trim();
      const mustChange = String(rows[i][11] || '').trim();
      if (!mfaEnabled) custSheet.getRange(rIdx, 9).setValue('TRUE');
      if (!mfaMethod) custSheet.getRange(rIdx, 10).setValue('Auto');
      if (!mustChange) custSheet.getRange(rIdx, 12).setValue('TRUE');
    }
  }

  // Ensure Marketer_Sales & Store Inventory tabs + settings exist
  getMarketerSalesSheet_();
  getRawMaterialsSheet_();
  getInventoryTxnsSheet_();
  getPreMixStockSheet_();
  getPreMixReceivesSheet_();
  getPreMixIssuesSheet_();
  getMixingStockSheet_();
  getMixingReceivesSheet_();
  getMixingBatchesSheet_();
  getBakingBatchesSheet_();
  getFinishedStockSheet_();
  getPackagingQaqcSheet_();
  getFgReceivesSheet_();
  getFgStockSheet_();
  getFgIssuesSheet_();
  getSalesReceivesSheet_();
  getSalesStockSheet_();
  getSalesReleasesSheet_();
  getHrEmployeesSheet_();
  getHrAttendanceSheet_();
  getHrLeavesSheet_();
  getHrLoansSheet_();
  getHrPayrollSheet_();
  getHrPhotosSheet_();
  getExpensesSheet_();
  getCoaSheet_();
  getGlJournalSheet_();
  getControlFlagsSheet_();
  getTicketsSheet_();
  getOrdersSheet_();
  getCreditPaymentsSheet_();
  getCashierPaymentsSheet_();
  getMaintEquipmentSheet_();
  getMaintWorkOrdersSheet_();
  getSparePartsSheet_();
  getSparePartsTxnsSheet_();
  getCustomerRegisterSheet_();
  getCustomerPhotosSheet_();
  getBackupLogsSheet_();
  getHelpDeskSheet_();
  getRegisteredDevicesSheet_();
  const settingsSheet = getSettingsSheet_();
  const sMap = readSettingsMap_();
  if (sMap.staffMfaRequired === undefined) settingsSheet.appendRow(['staffMfaRequired', 'TRUE']);
  if (sMap.customerMfaRequired === undefined) settingsSheet.appendRow(['customerMfaRequired', 'TRUE']);
  if (sMap.deviceRegistrationRequired === undefined) settingsSheet.appendRow(['deviceRegistrationRequired', 'TRUE']);
  if (sMap.salesPoints === undefined) settingsSheet.appendRow(['salesPoints', 'Main Bakery Sales Point, Outside Sales Bay, Depot / Branch']);
  if (sMap.storeLocations === undefined) settingsSheet.appendRow(['storeLocations', 'Main Dry Store, Cool Store, Packaging Store, Fuel & Utility Store']);
  if (sMap.ovens === undefined) settingsSheet.appendRow(['ovens', 'Oven 1 (Rotary), Oven 2 (Deck), Oven 3 (Gas Deck)']);
  if (sMap.mixerMachines === undefined) settingsSheet.appendRow(['mixerMachines', 'Spiral Mixer 1 (200kg), Spiral Mixer 2 (120kg), Dough Mixer 3 (80kg)']);
  if (sMap.packagingLines === undefined) settingsSheet.appendRow(['packagingLines', 'Packaging Line 1 (Wrapping), Packaging Line 2 (Slicing & Bagging)']);
  if (sMap.nonPerfectDiscountPct === undefined) settingsSheet.appendRow(['nonPerfectDiscountPct', '20']);
  if (sMap.expiryAlertDays === undefined) settingsSheet.appendRow(['expiryAlertDays', '30']);
  if (sMap.hrDepartments === undefined) settingsSheet.appendRow(['hrDepartments', 'Production / Baking, Pre-Mix Unit, Store & Inventory, Dispatch & Logistics, Marketing & Sales, Accounts & Finance, HR & Admin, Security & Maintenance']);
  if (sMap.hrLateGraceMins === undefined) settingsSheet.appendRow(['hrLateGraceMins', '15']);
  if (sMap.hrWorkingDaysMonth === undefined) settingsSheet.appendRow(['hrWorkingDaysMonth', '26']);
  if (sMap.hrOvertimeRatePerHour === undefined) settingsSheet.appendRow(['hrOvertimeRatePerHour', '1000']);

  encryptExistingPins();
  logAudit_('System Admin', 'Admin', 'SECURITY_UPGRADE', 'Upgraded sheets for MFA & First-Login Password Enforcement');
  Logger.log('Security upgrade complete: MFA columns, First-Login enforcement, and SHA-256 encryption are active.');
}

function encryptExistingPins() {
  getHashPepper_();
  let staffEncrypted = 0;
  let custEncrypted = 0;

  const staffSheet = getStaffSheet_();
  const sLast = staffSheet.getLastRow();
  if (sLast > 1) {
    const sVals = staffSheet.getRange(2, 5, sLast - 1, 1).getValues();
    for (let i = 0; i < sVals.length; i++) {
      const raw = String(sVals[i][0] || '').trim();
      if (raw && !isHashedPin_(raw)) {
        staffSheet.getRange(i + 2, 5).setValue(hashSecret_(raw));
        staffEncrypted++;
      }
    }
  }

  const custSheet = getCustomersSheet_();
  const cLast = custSheet.getLastRow();
  if (cLast > 1) {
    const cVals = custSheet.getRange(2, 5, cLast - 1, 1).getValues();
    for (let i = 0; i < cVals.length; i++) {
      const raw = String(cVals[i][0] || '').trim();
      if (raw && !isHashedPin_(raw)) {
        custSheet.getRange(i + 2, 5).setValue(hashSecret_(raw));
        custEncrypted++;
      }
    }
  }

  if (staffEncrypted > 0 || custEncrypted > 0) {
    logAudit_('System Admin', 'Admin', 'ENCRYPT_PINS', `Encrypted ${staffEncrypted} staff PIN(s) and ${custEncrypted} customer PIN(s)`);
  }
  Logger.log(`Encrypted ${staffEncrypted} Staff PIN(s) and ${custEncrypted} Customer PIN(s).`);
}

function setupMarketerModule() {
  getMarketerSalesSheet_();
  const settingsSheet = getSettingsSheet_();
  const sMap = readSettingsMap_();
  if (sMap.salesPoints === undefined) {
    settingsSheet.appendRow(['salesPoints', 'Main Bakery Sales Point, Outside Sales Bay, Depot / Branch']);
  }
  logAudit_('System Admin', 'Admin', 'SETUP_MARKETER_MODULE', 'Initialized Marketer_Sales sheet and sales points');
  Logger.log('Marketer_Sales sheet initialized successfully.');
}

function setupStoreInventoryModule() {
  getRawMaterialsSheet_();
  getInventoryTxnsSheet_();
  getOrCreateWaybillFolder_();
  const settingsSheet = getSettingsSheet_();
  const sMap = readSettingsMap_();
  if (sMap.storeLocations === undefined) {
    settingsSheet.appendRow(['storeLocations', 'Main Dry Store, Cool Store, Packaging Store, Fuel & Utility Store']);
  }
  logAudit_('System Admin', 'Admin', 'SETUP_STORE_INVENTORY', 'Initialized Raw_Materials, Inventory_Transactions sheets and Waybills folder');
  Logger.log('Store Inventory & Raw Materials module initialized successfully.');
}

function setupPreMixModule() {
  getPreMixStockSheet_();
  const recSheet = getPreMixReceivesSheet_();
  getPreMixIssuesSheet_();

  // Backfill any already-approved 'Issue to Pre-Mix Unit' store txns not yet in PreMix_Receives
  const txnSheet = getInventoryTxnsSheet_();
  const tLr = txnSheet.getLastRow();
  const rLr = recSheet.getLastRow();
  const existingStoreIds = {};
  if (rLr > 1) {
    recSheet.getRange(2, 4, rLr - 1, 1).getValues().forEach(r => {
      if (r[0]) existingStoreIds[String(r[0]).trim()] = true;
    });
  }
  let backfilled = 0;
  if (tLr > 1) {
    const tRows = txnSheet.getRange(2, 1, tLr - 1, INVENTORY_TXN_HEADERS.length).getValues();
    tRows.forEach(row => {
      const txn = rowToInventoryTxn_(row);
      if (txn.txnType === 'Issue to Pre-Mix Unit' && txn.approvalStatus === 'Approved' && !existingStoreIds[txn.txnId]) {
        createPreMixIncomingFromStore_(txn, txn.l1ApprovedBy || 'Store Supervisor');
        backfilled++;
      }
    });
  }
  logAudit_('System Admin', 'Admin', 'SETUP_PREMIX_MODULE', `Initialized PreMix sheets (backfilled ${backfilled} approved store transfer(s))`);
  Logger.log(`Pre-Mix Unit module initialized. Backfilled ${backfilled} approved store transfer(s).`);
}

function setupBakersModule() {
  getBakingBatchesSheet_();
  getFinishedStockSheet_();
  const settingsSheet = getSettingsSheet_();
  const sMap = readSettingsMap_();
  if (sMap.ovens === undefined) {
    settingsSheet.appendRow(['ovens', 'Oven 1 (Rotary), Oven 2 (Deck), Oven 3 (Gas Deck)']);
  }
  logAudit_('System Admin', 'Admin', 'SETUP_BAKERS_MODULE', 'Initialized Baking_Batches and Finished_Goods_Stock sheets');
  Logger.log('Bakers Module initialized successfully.');
}

function setupHrModule() {
  getHrEmployeesSheet_();
  getHrAttendanceSheet_();
  getHrLeavesSheet_();
  getHrLoansSheet_();
  getHrPayrollSheet_();
  getHrPhotosSheet_();
  getOrCreateStaffPhotosFolder_();
  const settingsSheet = getSettingsSheet_();
  const sMap = readSettingsMap_();
  if (sMap.hrDepartments === undefined) settingsSheet.appendRow(['hrDepartments', 'Production / Baking, Pre-Mix Unit, Store & Inventory, Dispatch & Logistics, Marketing & Sales, Accounts & Finance, HR & Admin, Security & Maintenance']);
  if (sMap.hrLateGraceMins === undefined) settingsSheet.appendRow(['hrLateGraceMins', '15']);
  if (sMap.hrWorkingDaysMonth === undefined) settingsSheet.appendRow(['hrWorkingDaysMonth', '26']);
  if (sMap.hrOvertimeRatePerHour === undefined) settingsSheet.appendRow(['hrOvertimeRatePerHour', '1000']);
  logAudit_('System Admin', 'Admin', 'SETUP_HR_MODULE', 'Initialized HR_Employees, HR_Attendance, HR_Leave_Requests, HR_Staff_Loans, and HR_Payroll sheets');
  Logger.log('Complete HR Module initialized successfully.');
}

function setupMixingModule() {
  getMixingStockSheet_();
  const recSheet = getMixingReceivesSheet_();
  getMixingBatchesSheet_();
  const settingsSheet = getSettingsSheet_();
  const sMap = readSettingsMap_();
  if (sMap.mixerMachines === undefined) {
    settingsSheet.appendRow(['mixerMachines', 'Spiral Mixer 1 (200kg), Spiral Mixer 2 (120kg), Dough Mixer 3 (80kg)']);
  }

  // Backfill any already-approved Store ('Issue to Mixing Unit') and Pre-Mix ('Issued to Production') items
  const rLr = recSheet.getLastRow();
  const existingRefs = {};
  if (rLr > 1) {
    recSheet.getRange(2, 4, rLr - 1, 4).getValues().forEach(r => {
      existingRefs[String(r[0]) + '|' + String(r[1]) + '|' + String(r[3])] = true;
    });
  }
  let backfilled = 0;

  const txnSheet = getInventoryTxnsSheet_();
  const tLr = txnSheet.getLastRow();
  if (tLr > 1) {
    txnSheet.getRange(2, 1, tLr - 1, INVENTORY_TXN_HEADERS.length).getValues().forEach(row => {
      const txn = rowToInventoryTxn_(row);
      if (txn.txnType === 'Issue to Mixing Unit' && txn.approvalStatus === 'Approved') {
        const key = 'Main Store|' + txn.txnId + '|' + txn.materialId;
        if (!existingRefs[key]) {
          createMixingIncomingFromStore_(txn, txn.l1ApprovedBy || 'Store Supervisor');
          existingRefs[key] = true;
          backfilled++;
        }
      }
    });
  }

  const pmIssSheet = getPreMixIssuesSheet_();
  const pLr = pmIssSheet.getLastRow();
  if (pLr > 1) {
    pmIssSheet.getRange(2, 1, pLr - 1, PREMIX_ISSUE_HEADERS.length).getValues().forEach(row => {
      const iss = rowToPreMixIssue_(row);
      if (iss.approvalStatus === 'Issued to Production') {
        backfilled += createMixingIncomingFromPreMix_(iss, iss.approvedBy || 'Pre-Mix Supervisor');
      }
    });
  }

  logAudit_('System Admin', 'Admin', 'SETUP_MIXING_MODULE', `Initialized Mixing_Stock, Mixing_Receives, Mixing_Batches (backfilled ${backfilled} transfer(s))`);
  Logger.log(`Mixing Unit module initialized. Backfilled ${backfilled} transfer(s).`);
}

function setupPackagingFgSalesModules() {
  getPackagingQaqcSheet_();
  getFgReceivesSheet_();
  getFgStockSheet_();
  getFgIssuesSheet_();
  getSalesReceivesSheet_();
  getSalesStockSheet_();
  getSalesReleasesSheet_();

  const settingsSheet = getSettingsSheet_();
  const sMap = readSettingsMap_();
  if (sMap.packagingLines === undefined) {
    settingsSheet.appendRow(['packagingLines', 'Packaging Line 1 (Wrapping), Packaging Line 2 (Slicing & Bagging)']);
  }
  if (sMap.nonPerfectDiscountPct === undefined) {
    settingsSheet.appendRow(['nonPerfectDiscountPct', '20']);
  }

  // Backfill any already-verified Baking_Batches not yet queued in Packaging_QAQC
  const pkgSheet = getPackagingQaqcSheet_();
  const pLr = pkgSheet.getLastRow();
  const existingBakeIds = {};
  if (pLr > 1) {
    pkgSheet.getRange(2, 4, pLr - 1, 1).getValues().forEach(r => {
      if (r[0]) existingBakeIds[String(r[0]).trim()] = true;
    });
  }
  let backfilled = 0;
  const bSheet = getBakingBatchesSheet_();
  const bLr = bSheet.getLastRow();
  if (bLr > 1) {
    bSheet.getRange(2, 1, bLr - 1, BAKING_BATCH_HEADERS.length).getValues().forEach(row => {
      const batch = rowToBakingBatch_(row);
      if (batch.approvalStatus === 'Verified & Handed Over' && !existingBakeIds[batch.batchId]) {
        createPackagingIncomingFromBaker_(batch, batch.verifiedBy || 'Production Supervisor');
        existingBakeIds[batch.batchId] = true;
        backfilled++;
      }
    });
  }

  logAudit_('System Admin', 'Admin', 'SETUP_PKG_FG_SALES', `Initialized Packaging/QAQC, FG Store & Sales Unit sheets (backfilled ${backfilled} verified baking batch(es))`);
  Logger.log(`Packaging/QAQC, FG Store & Sales Unit modules initialized. Backfilled ${backfilled} baking batch(es).`);
}

function setupExpensesAndAccountingModules() {
  getExpensesSheet_();
  getCoaSheet_();
  getGlJournalSheet_();
  getOrCreateExpenseFolder_();
  const syncRes = syncOperationalModulesToGl_('System Setup', 'Admin');
  logAudit_('System Admin', 'Admin', 'SETUP_EXPENSES_ACCOUNTING', `Initialized Expenses, Chart_of_Accounts & GL_Journal (auto-synced ${syncRes.posted} historical entries)`);
  Logger.log(`Expenses & Accounting modules initialized. Auto-synced ${syncRes.posted} operational entries into GL_Journal.`);
}

function setupStoreQaqcVetting() {
  const txnSheet = getInventoryTxnsSheet_();
  ensureSheetColumns_(txnSheet, INVENTORY_TXN_HEADERS);
  const settingsSheet = getSettingsSheet_();
  const sMap = readSettingsMap_();
  if (sMap.expiryAlertDays === undefined) {
    settingsSheet.appendRow(['expiryAlertDays', '30']);
  }
  logAudit_('System Admin', 'Admin', 'SETUP_STORE_QAQC_VETTING', 'Added QA/QC Expiry Date & Quality Control vetting columns to Inventory_Transactions');
  Logger.log('Store QA/QC Expiry & Quality Control Vetting columns initialized successfully.');
}

function setupExecutiveDashboardModule() {
  getControlFlagsSheet_();
  logAudit_('System Admin', 'Admin', 'SETUP_EXECUTIVE_DASHBOARD', 'Initialized Executive_Control_Flags sheet for MD/CEO, COO & Group Internal Control Manager');
  Logger.log('Executive & Internal Control Overview Dashboard initialized successfully.');
}

function setupCustomerServiceModule() {
  getTicketsSheet_();
  getOrCreateSupportFolder_();
  logAudit_('System Admin', 'Admin', 'SETUP_CUSTOMER_SERVICE', 'Initialized Customer_Tickets sheet & Support Evidence Drive folder for Omnichannel Customer Service Hub');
  Logger.log('All-in-One Customer Service & Omnichannel Complaints Hub initialized successfully.');
}

function setupCustomerCreditModule() {
  ensureSheetColumns_(getCustomersSheet_(), CUSTOMER_HEADERS);
  ensureSheetColumns_(getOrdersSheet_(), ORDER_HEADERS);
  getCreditPaymentsSheet_();
  logAudit_('System Admin', 'Admin', 'SETUP_CUSTOMER_CREDIT', 'Added Customer Credit Limit / Terms columns to Customers & Orders and initialized Customer_Credit_Payments ledger');
  Logger.log('Customer Credit Purchase & Receivables module initialized successfully.');
}

function setupStaffOrderingModule() {
  ensureSheetColumns_(getOrdersSheet_(), ORDER_HEADERS);
  ensureSheetColumns_(getCustomersSheet_(), CUSTOMER_HEADERS);
  getCreditPaymentsSheet_();
  logAudit_('System Admin', 'Admin', 'SETUP_STAFF_ORDERING', 'Added Order Source, Placed By Staff & Placed By Role columns to Orders for Staff Assisted Ordering');
  Logger.log('Staff Assisted Ordering module initialized successfully.');
}

function setupCashierModule() {
  ensureSheetColumns_(getOrdersSheet_(), ORDER_HEADERS);
  ensureSheetColumns_(getCustomersSheet_(), CUSTOMER_HEADERS);
  getCreditPaymentsSheet_();
  getCashierPaymentsSheet_();
  logAudit_('System Admin', 'Admin', 'SETUP_CASHIER_MODULE', 'Initialized Cashier_Payments sheet for Multi-Method & Split Counter Payments');
  Logger.log('Cashier Counter Payment module initialized successfully.');
}

function setupMaintenanceModule() {
  getMaintEquipmentSheet_();
  getMaintWorkOrdersSheet_();
  getSparePartsSheet_();
  getSparePartsTxnsSheet_();
  getOrCreateMaintFolder_();
  logAudit_('System Admin', 'Admin', 'SETUP_MAINTENANCE_MODULE', 'Initialized Maintenance_Equipment, Maintenance_WorkOrders, Spare_Parts_Inventory, and Spare_Parts_Txns sheets');
  Logger.log('Maintenance, Repairs & Spare Parts module initialized successfully.');
}

function setupCustomerRegistrationModule() {
  getCustomerRegisterSheet_();
  getCustomerPhotosSheet_();
  getOrCreateCustDocsFolder_();
  getOrCreateCustPhotosFolder_();
  logAudit_('System Admin', 'Admin', 'SETUP_CUSTOMER_REGISTER', 'Initialized Customer_Register, Customer_Photos & Drive folders');
  Logger.log('Customer Registration Database & Photo Capture module initialized successfully.');
}

function setupHelpDeskModule() {
  getHelpDeskSheet_();
  getOrCreateHelpDeskFolder_();
  logAudit_('System Admin', 'Admin', 'SETUP_HELPDESK', 'Initialized Staff_HelpDesk_Tickets sheet & HelpDesk Drive folder for IT & Maintenance Help Desk');
  Logger.log('IT & Maintenance Staff Help Desk module initialized successfully.');
}

function setupAutomatedBackupSystem() {
  getBackupLogsSheet_();
  const folder = getOrCreateBackupFolder_();
  const cfg = readBackupConfig_();
  if (cfg.hostEmail) shareBackupFolderWithHost_(folder, cfg.hostEmail, cfg.hostRole);
  const trigCount = installBackupTriggers_(cfg.schedule || 'every_15m', cfg.realtimeEnabled !== false);
  logAudit_('System Admin', 'Admin', 'SETUP_BACKUP_SYSTEM', `Initialized Backup_Logs, Drive folder & ${trigCount} automated backup trigger(s)`);
  Logger.log('Automated Real-Time Database Backup System initialized. Active triggers: ' + trigCount);
}

function setupProductionSheets() {
  getHashPepper_();
  getOrdersSheet_();
  getCustomersSheet_();
  getStaffSheet_();
  getProductsSheet_();
  getSettingsSheet_();
  getAuditSheet_();
  getMarketerSalesSheet_();
  getRawMaterialsSheet_();
  getInventoryTxnsSheet_();
  getPreMixStockSheet_();
  getPreMixReceivesSheet_();
  getPreMixIssuesSheet_();
  getMixingStockSheet_();
  getMixingReceivesSheet_();
  getMixingBatchesSheet_();
  getBakingBatchesSheet_();
  getFinishedStockSheet_();
  getPackagingQaqcSheet_();
  getFgReceivesSheet_();
  getFgStockSheet_();
  getFgIssuesSheet_();
  getSalesReceivesSheet_();
  getSalesStockSheet_();
  getSalesReleasesSheet_();
  getHrEmployeesSheet_();
  getHrAttendanceSheet_();
  getHrLeavesSheet_();
  getHrLoansSheet_();
  getHrPayrollSheet_();
  getHrPhotosSheet_();
  getExpensesSheet_();
  getCoaSheet_();
  getGlJournalSheet_();
  getControlFlagsSheet_();
  getTicketsSheet_();
  getCreditPaymentsSheet_();
  getCashierPaymentsSheet_();
  getMaintEquipmentSheet_();
  getMaintWorkOrdersSheet_();
  getSparePartsSheet_();
  getSparePartsTxnsSheet_();
  getCustomerRegisterSheet_();
  getCustomerPhotosSheet_();
  getBackupLogsSheet_();
  getHelpDeskSheet_();
  getRegisteredDevicesSheet_();
  getOrCreateCustDocsFolder_();
  getOrCreateHelpDeskFolder_();
  getOrCreateCustPhotosFolder_();
  getOrCreateStaffPhotosFolder_();
  getOrCreateBackupFolder_();
  getOrCreateReceiptFolder_();
  getOrCreateWaybillFolder_();
  getOrCreateExpenseFolder_();
  getOrCreateSupportFolder_();
  getOrCreateMaintFolder_();
  upgradeSecurityColumns();
}

// ============================================================================
// SHEET ACCESSORS & MAPPERS
// ============================================================================

function getOrCreateSheet_(name, headers, seedRows) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#1B365D')
      .setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
    if (seedRows && seedRows.length) seedRows.forEach(r => sheet.appendRow(r));
  }
  return sheet;
}

function getOrdersSheet_() {
  const sh = getOrCreateSheet_(SHEETS.ORDERS, ORDER_HEADERS, []);
  ensureSheetColumns_(sh, ORDER_HEADERS);
  return sh;
}
function getCreditPaymentsSheet_() {
  const sh = getOrCreateSheet_(SHEETS.CREDIT_PAYMENTS, CREDIT_PAYMENT_HEADERS, []);
  ensureSheetColumns_(sh, CREDIT_PAYMENT_HEADERS);
  return sh;
}
function getCashierPaymentsSheet_() {
  const sh = getOrCreateSheet_(SHEETS.CASHIER_PAYMENTS, CASHIER_PAYMENT_HEADERS, []);
  ensureSheetColumns_(sh, CASHIER_PAYMENT_HEADERS);
  return sh;
}
function getCustomersSheet_() {
  const sh = getOrCreateSheet_(SHEETS.CUSTOMERS, CUSTOMER_HEADERS, []);
  ensureSheetColumns_(sh, CUSTOMER_HEADERS);
  return sh;
}
function getProductsSheet_() { return getOrCreateSheet_(SHEETS.PRODUCTS, PRODUCT_HEADERS, DEFAULT_PRODUCTS_SEED); }
function getSettingsSheet_() { return getOrCreateSheet_(SHEETS.SETTINGS, SETTINGS_HEADERS, DEFAULT_SETTINGS_SEED); }
function getAuditSheet_() { return getOrCreateSheet_(SHEETS.AUDIT, AUDIT_HEADERS, []); }
function getMarketerSalesSheet_() {
  const sh = getOrCreateSheet_(SHEETS.MARKETER_SALES, MARKETER_SALES_HEADERS, []);
  ensureSheetColumns_(sh, MARKETER_SALES_HEADERS);
  return sh;
}
function getRawMaterialsSheet_() {
  const sh = getOrCreateSheet_(SHEETS.RAW_MATERIALS, RAW_MATERIAL_HEADERS, DEFAULT_RAW_MATERIALS_SEED);
  ensureSheetColumns_(sh, RAW_MATERIAL_HEADERS);
  return sh;
}
function getInventoryTxnsSheet_() {
  const sh = getOrCreateSheet_(SHEETS.INVENTORY_TXNS, INVENTORY_TXN_HEADERS, []);
  ensureSheetColumns_(sh, INVENTORY_TXN_HEADERS);
  return sh;
}
function getPreMixStockSheet_() {
  const sh = getOrCreateSheet_(SHEETS.PREMIX_STOCK, PREMIX_STOCK_HEADERS, []);
  ensureSheetColumns_(sh, PREMIX_STOCK_HEADERS);
  return sh;
}
function getPreMixReceivesSheet_() {
  const sh = getOrCreateSheet_(SHEETS.PREMIX_RECEIVES, PREMIX_RECEIVE_HEADERS, []);
  ensureSheetColumns_(sh, PREMIX_RECEIVE_HEADERS);
  return sh;
}
function getPreMixIssuesSheet_() {
  const sh = getOrCreateSheet_(SHEETS.PREMIX_ISSUES, PREMIX_ISSUE_HEADERS, []);
  ensureSheetColumns_(sh, PREMIX_ISSUE_HEADERS);
  return sh;
}
function getMixingStockSheet_() {
  const sh = getOrCreateSheet_(SHEETS.MIXING_STOCK, MIXING_STOCK_HEADERS, []);
  ensureSheetColumns_(sh, MIXING_STOCK_HEADERS);
  return sh;
}
function getMixingReceivesSheet_() {
  const sh = getOrCreateSheet_(SHEETS.MIXING_RECEIVES, MIXING_RECEIVE_HEADERS, []);
  ensureSheetColumns_(sh, MIXING_RECEIVE_HEADERS);
  return sh;
}
function getMixingBatchesSheet_() {
  const sh = getOrCreateSheet_(SHEETS.MIXING_BATCHES, MIXING_BATCH_HEADERS, []);
  ensureSheetColumns_(sh, MIXING_BATCH_HEADERS);
  return sh;
}
function getBakingBatchesSheet_() {
  const sh = getOrCreateSheet_(SHEETS.BAKING_BATCHES, BAKING_BATCH_HEADERS, []);
  ensureSheetColumns_(sh, BAKING_BATCH_HEADERS);
  return sh;
}
function getFinishedStockSheet_() {
  const sh = getOrCreateSheet_(SHEETS.FINISHED_STOCK, FINISHED_STOCK_HEADERS, []);
  ensureSheetColumns_(sh, FINISHED_STOCK_HEADERS);
  return sh;
}
function getPackagingQaqcSheet_() {
  const sh = getOrCreateSheet_(SHEETS.PACKAGING_QAQC, PACKAGING_QAQC_HEADERS, []);
  ensureSheetColumns_(sh, PACKAGING_QAQC_HEADERS);
  return sh;
}
function getFgReceivesSheet_() {
  const sh = getOrCreateSheet_(SHEETS.FG_RECEIVES, FG_RECEIVE_HEADERS, []);
  ensureSheetColumns_(sh, FG_RECEIVE_HEADERS);
  return sh;
}
function getFgStockSheet_() {
  const sh = getOrCreateSheet_(SHEETS.FG_STOCK, FG_STOCK_HEADERS, []);
  ensureSheetColumns_(sh, FG_STOCK_HEADERS);
  return sh;
}
function getFgIssuesSheet_() {
  const sh = getOrCreateSheet_(SHEETS.FG_ISSUES, FG_ISSUE_HEADERS, []);
  ensureSheetColumns_(sh, FG_ISSUE_HEADERS);
  return sh;
}
function getSalesReceivesSheet_() {
  const sh = getOrCreateSheet_(SHEETS.SALES_RECEIVES, SALES_RECEIVE_HEADERS, []);
  ensureSheetColumns_(sh, SALES_RECEIVE_HEADERS);
  return sh;
}
function getSalesStockSheet_() {
  const sh = getOrCreateSheet_(SHEETS.SALES_STOCK, SALES_STOCK_HEADERS, []);
  ensureSheetColumns_(sh, SALES_STOCK_HEADERS);
  return sh;
}
function getSalesReleasesSheet_() {
  const sh = getOrCreateSheet_(SHEETS.SALES_RELEASES, SALES_RELEASE_HEADERS, []);
  ensureSheetColumns_(sh, SALES_RELEASE_HEADERS);
  return sh;
}
function getHrEmployeesSheet_() {
  const sh = getOrCreateSheet_(SHEETS.HR_EMPLOYEES, HR_EMPLOYEE_HEADERS, []);
  ensureSheetColumns_(sh, HR_EMPLOYEE_HEADERS);
  return sh;
}
function getHrAttendanceSheet_() {
  const sh = getOrCreateSheet_(SHEETS.HR_ATTENDANCE, HR_ATTENDANCE_HEADERS, []);
  ensureSheetColumns_(sh, HR_ATTENDANCE_HEADERS);
  return sh;
}
function getHrLeavesSheet_() {
  const sh = getOrCreateSheet_(SHEETS.HR_LEAVES, HR_LEAVE_HEADERS, []);
  ensureSheetColumns_(sh, HR_LEAVE_HEADERS);
  return sh;
}
function getHrLoansSheet_() {
  const sh = getOrCreateSheet_(SHEETS.HR_LOANS, HR_LOAN_HEADERS, []);
  ensureSheetColumns_(sh, HR_LOAN_HEADERS);
  return sh;
}
function getHrPayrollSheet_() {
  const sh = getOrCreateSheet_(SHEETS.HR_PAYROLL, HR_PAYROLL_HEADERS, []);
  ensureSheetColumns_(sh, HR_PAYROLL_HEADERS);
  return sh;
}
function getExpensesSheet_() {
  const sh = getOrCreateSheet_(SHEETS.EXPENSES, EXPENSE_HEADERS, []);
  ensureSheetColumns_(sh, EXPENSE_HEADERS);
  return sh;
}
function getCoaSheet_() {
  const sh = getOrCreateSheet_(SHEETS.CHART_OF_ACCOUNTS, COA_HEADERS, DEFAULT_COA_SEED);
  ensureSheetColumns_(sh, COA_HEADERS);
  return sh;
}
function getGlJournalSheet_() {
  const sh = getOrCreateSheet_(SHEETS.GL_JOURNAL, GL_JOURNAL_HEADERS, []);
  ensureSheetColumns_(sh, GL_JOURNAL_HEADERS);
  return sh;
}
function getControlFlagsSheet_() {
  const sh = getOrCreateSheet_(SHEETS.CONTROL_FLAGS, CONTROL_FLAG_HEADERS, []);
  ensureSheetColumns_(sh, CONTROL_FLAG_HEADERS);
  return sh;
}
function getTicketsSheet_() {
  const sh = getOrCreateSheet_(SHEETS.TICKETS, TICKET_HEADERS, []);
  ensureSheetColumns_(sh, TICKET_HEADERS);
  return sh;
}
function getMaintEquipmentSheet_() {
  const sh = getOrCreateSheet_(SHEETS.MAINT_EQUIPMENT, MAINT_EQUIPMENT_HEADERS, DEFAULT_MAINT_EQUIPMENT_SEED);
  ensureSheetColumns_(sh, MAINT_EQUIPMENT_HEADERS);
  return sh;
}
function getMaintWorkOrdersSheet_() {
  const sh = getOrCreateSheet_(SHEETS.MAINT_WORK_ORDERS, MAINT_WO_HEADERS, []);
  ensureSheetColumns_(sh, MAINT_WO_HEADERS);
  return sh;
}
function getSparePartsSheet_() {
  const sh = getOrCreateSheet_(SHEETS.SPARE_PARTS, SPARE_PARTS_HEADERS, DEFAULT_SPARE_PARTS_SEED);
  ensureSheetColumns_(sh, SPARE_PARTS_HEADERS);
  return sh;
}
function getSparePartsTxnsSheet_() {
  const sh = getOrCreateSheet_(SHEETS.SPARE_PARTS_TXNS, SPARE_PARTS_TXN_HEADERS, []);
  ensureSheetColumns_(sh, SPARE_PARTS_TXN_HEADERS);
  return sh;
}
function getOrCreateMaintFolder_() {
  const folders = DriveApp.getFoldersByName(MAINT_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(MAINT_FOLDER_NAME);
}
function saveMaintenancePhotoToDrive_(base64Data, mimeType, fileName, woId) {
  return saveFileToFolder_(getOrCreateMaintFolder_(), base64Data, mimeType, fileName || 'maintenance_photo', woId);
}
function rowToMaintEquipment_(row) {
  return {
    equipmentId: String(row[0] || ''),
    equipmentName: String(row[1] || ''),
    category: String(row[2] || 'Ovens & Baking'),
    location: String(row[3] || ''),
    serialNo: String(row[4] || ''),
    status: String(row[5] || 'Operational'),
    lastServicedDate: String(row[6] || ''),
    nextServiceDate: String(row[7] || ''),
    serviceIntervalDays: Math.max(1, parseInt(row[8], 10) || 60),
    vendorContact: String(row[9] || ''),
    notes: String(row[10] || ''),
    createdAt: String(row[11] || ''),
    updatedAt: String(row[12] || ''),
  };
}
function rowToMaintWorkOrder_(row) {
  let partsUsed = [];
  try { partsUsed = row[25] ? JSON.parse(row[25]) : []; } catch (e) { partsUsed = []; }
  const laborCost = Number(row[17] || 0);
  const partsCost = Number(row[18] || 0);
  const totalCost = row[19] !== '' && row[19] !== undefined ? Number(row[19] || 0) : (laborCost + partsCost);
  return {
    workOrderId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    reportedDate: String(row[2] || ''),
    equipmentId: String(row[3] || ''),
    equipmentName: String(row[4] || ''),
    location: String(row[5] || ''),
    issueType: String(row[6] || 'Corrective Repair'),
    priority: String(row[7] || 'Medium'),
    description: String(row[8] || ''),
    photoUrl: String(row[9] || ''),
    reportedBy: String(row[10] || ''),
    reportedRole: String(row[11] || ''),
    assignedTech: String(row[12] || ''),
    status: String(row[13] || 'Reported'),
    diagnosis: String(row[14] || ''),
    repairAction: String(row[15] || ''),
    downtimeHours: Number(row[16] || 0),
    laborCost: laborCost,
    partsCost: partsCost,
    totalCost: totalCost,
    paymentMethod: String(row[20] || 'Bank Transfer'),
    approvedBy: String(row[21] || ''),
    completedAt: String(row[22] || ''),
    glEntryId: String(row[23] || ''),
    notes: String(row[24] || ''),
    partsUsed: partsUsed,
  };
}
function rowToSparePart_(row) {
  const cur = Number(row[5] || 0);
  const min = Number(row[6] || 0);
  const max = Number(row[7] || 0);
  const cost = Number(row[8] || 0);
  return {
    partId: String(row[0] || ''),
    partName: String(row[1] || ''),
    category: String(row[2] || 'General'),
    compatibleEquipment: String(row[3] || ''),
    unit: String(row[4] || 'Piece'),
    currentStock: cur,
    reorderLevel: min,
    maxLevel: max,
    unitCost: cost,
    stockValue: row[9] !== '' && row[9] !== undefined ? Number(row[9] || 0) : Math.round(cur * cost),
    stockStatus: String(row[10] || computeStockStatus_(cur, min, max)),
    storageBin: String(row[11] || ''),
    supplier: String(row[12] || ''),
    lastRestockedAt: String(row[13] || ''),
    active: String(row[14]).toUpperCase() !== 'FALSE',
  };
}
function rowToSparePartTxn_(row) {
  const txnType = String(row[3] || 'Issued to Repair (Replacement)');
  const stockAfter = row[15] === '' || row[15] === undefined ? null : Number(row[15]);
  const defaultStatus = txnType === 'Issued to Repair (Replacement)'
    ? (stockAfter !== null ? 'Released' : 'Pending Internal Control')
    : 'Completed';
  return {
    txnId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    businessDate: String(row[2] || ''),
    txnType: txnType,
    partId: String(row[4] || ''),
    partName: String(row[5] || ''),
    unit: String(row[6] || 'Piece'),
    quantity: Number(row[7] || 0),
    unitCost: Number(row[8] || 0),
    totalCost: Number(row[9] || 0),
    workOrderId: String(row[10] || ''),
    equipmentName: String(row[11] || ''),
    oldPartReturned: String(row[12] || 'N/A'),
    techOrSupplier: String(row[13] || ''),
    stockBefore: row[14] === '' || row[14] === undefined ? null : Number(row[14]),
    stockAfter: stockAfter,
    loggedBy: String(row[16] || ''),
    loggedRole: String(row[17] || ''),
    notes: String(row[18] || ''),
    approvalStatus: String(row[19] || defaultStatus).trim(),
    icApprovedBy: String(row[20] || '').trim(),
    icApprovedRole: String(row[21] || '').trim(),
    icApprovedAt: String(row[22] || '').trim(),
    icNotes: String(row[23] || '').trim(),
    releasedBy: String(row[24] || '').trim(),
    releasedAt: String(row[25] || '').trim(),
  };
}


function getCustomerRegisterSheet_() {
  const sh = getOrCreateSheet_(SHEETS.CUSTOMER_REGISTER, CUSTOMER_REGISTER_HEADERS, []);
  ensureSheetColumns_(sh, CUSTOMER_REGISTER_HEADERS);
  return sh;
}
function getOrCreateCustDocsFolder_() {
  const folders = DriveApp.getFoldersByName(CUST_DOCS_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(CUST_DOCS_FOLDER_NAME);
}
function saveCustomerDocToDrive_(base64Data, mimeType, fileName, custCode) {
  return saveFileToFolder_(getOrCreateCustDocsFolder_(), base64Data, mimeType, fileName || 'customer_doc', custCode);
}
function nextCustomerRegisterCode_(custType, existingCodes) {
  const prefix = String(custType || '').toLowerCase() === 'distributor' ? 'FCV-DIST-' : 'FCV-RET-';
  let maxNum = 0;
  (existingCodes || []).forEach(cd => {
    const s = String(cd || '').trim().toUpperCase();
    if (s.indexOf(prefix) === 0) {
      const n = parseInt(s.slice(prefix.length), 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    }
  });
  return prefix + String(maxNum + 1).padStart(3, '0');
}
function rowToCustomerRegister_(row) {
  const qtyOrd = Number(row[32] || 0);
  const ordWk = Number(row[33] || 0);
  const expVol = row[34] !== '' && row[34] !== undefined ? Number(row[34] || 0) : Math.round(qtyOrd * ordWk * 4);
  return {
    customerCode: String(row[0] || ''),
    registrationDate: String(row[1] || '').slice(0, 10),
    customerType: String(row[2] || 'Retailer'),
    salesRep: String(row[3] || ''),
    businessName: String(row[4] || ''),
    ownerName: String(row[5] || ''),
    businessRegNo: String(row[6] || ''),
    phone: String(row[7] || ''),
    altPhone: String(row[8] || ''),
    email: String(row[9] || ''),
    businessAddress: String(row[10] || ''),
    townCommunity: String(row[11] || ''),
    lga: String(row[12] || ''),
    state: String(row[13] || ''),
    landmarkGps: String(row[14] || ''),
    yearsInBusiness: row[15] === '' || row[15] === undefined ? '' : Number(row[15]),
    outletType: String(row[16] || 'Shop'),
    otherOutlet: String(row[17] || ''),
    estSales: Number(row[18] || 0),
    mainProductsSold: String(row[19] || ''),
    numOutlets: row[20] === '' || row[20] === undefined ? 1 : Number(row[20]),
    preferredDays: String(row[21] || ''),
    preferredOrderMethod: String(row[22] || 'WhatsApp'),
    prodNormalLoaf: String(row[23] || 'No'),
    prodWheatLoaf: String(row[24] || 'No'),
    prodMixFruit: String(row[25] || 'No'),
    prodSmall: String(row[26] || 'No'),
    prodLarge: String(row[27] || 'No'),
    prodXtraLarge: String(row[28] || 'No'),
    prodMini: String(row[29] || 'No'),
    prodDelight: String(row[30] || 'No'),
    prodCrown: String(row[31] || 'No'),
    estQtyPerOrder: qtyOrd,
    estOrdersPerWeek: ordWk,
    expectedMonthlyVolume: expVol,
    preferredPack: String(row[35] || ''),
    paymentMethod: String(row[36] || 'Transfer'),
    paymentTermsRequested: String(row[37] || ''),
    deliveryRequired: String(row[38] || 'Yes'),
    deliveryAddress: String(row[39] || ''),
    receiverName: String(row[40] || ''),
    receiverPhone: String(row[41] || ''),
    ref1Name: String(row[42] || ''),
    ref1Phone: String(row[43] || ''),
    ref1Business: String(row[44] || ''),
    ref1Address: String(row[45] || ''),
    ref2Name: String(row[46] || ''),
    ref2Phone: String(row[47] || ''),
    ref2Business: String(row[48] || ''),
    ref2Address: String(row[49] || ''),
    docValidId: String(row[50] || 'No'),
    docBusinessReg: String(row[51] || 'No'),
    docProofAddress: String(row[52] || 'No'),
    docOther: String(row[53] || ''),
    declarationSigned: String(row[54] || 'No'),
    signatoryName: String(row[55] || ''),
    declarationDate: String(row[56] || '').slice(0, 10),
    businessStamp: String(row[57] || 'No'),
    approvalStatus: String(row[58] || 'Pending'),
    categoryApproved: String(row[59] || ''),
    assignedSalesRep: String(row[60] || ''),
    territoryRoute: String(row[61] || ''),
    creditFacility: String(row[62] || 'Not Approved'),
    approvedCreditLimit: Number(row[63] || 0),
    priceCategory: String(row[64] || 'Retail Standard'),
    reviewedBy: String(row[65] || ''),
    approvalDate: String(row[66] || '').slice(0, 10),
    managementApproval: String(row[67] || ''),
    docUrl: String(row[68] || ''),
    portalSynced: String(row[69] || 'FALSE').toUpperCase() === 'TRUE',
    loggedBy: String(row[70] || ''),
    loggedRole: String(row[71] || ''),
    createdAt: String(row[72] || ''),
    updatedAt: String(row[73] || ''),
    photoUrl: String(row[74] || ''),
  };
}

function getCustomerPhotosSheet_() {
  const sh = getOrCreateSheet_(SHEETS.CUSTOMER_PHOTOS, CUSTOMER_PHOTO_HEADERS, []);
  ensureSheetColumns_(sh, CUSTOMER_PHOTO_HEADERS);
  return sh;
}

function getOrCreateCustPhotosFolder_() {
  const folders = DriveApp.getFoldersByName(CUST_PHOTOS_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(CUST_PHOTOS_FOLDER_NAME);
}

function saveCustomerPhotoToDrive_(base64Data, mimeType, fileName, photoId) {
  if (!base64Data) return { viewUrl: '', thumbUrl: '' };
  const cleanBase64 = base64Data.indexOf(',') > -1 ? base64Data.split(',')[1] : base64Data;
  const decoded = Utilities.base64Decode(cleanBase64);
  const safeName = `${photoId}_${fileName || 'customer_photo.jpg'}`;
  const blob = Utilities.newBlob(decoded, mimeType || 'image/jpeg', safeName);
  const file = getOrCreateCustPhotosFolder_().createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const fid = file.getId();
  return {
    viewUrl: file.getUrl(),
    thumbUrl: `https://drive.google.com/thumbnail?id=${fid}&sz=w800`,
  };
}

function rowToCustomerPhoto_(row) {
  return {
    photoId: String(row[0] || ''),
    timestamp: String(row[1] || ''),
    customerCode: String(row[2] || ''),
    businessName: String(row[3] || ''),
    ownerName: String(row[4] || ''),
    phone: String(row[5] || ''),
    photoType: String(row[6] || 'Customer Portrait / Passport'),
    driveUrl: String(row[7] || ''),
    thumbUrl: String(row[8] || ''),
    locationTag: String(row[9] || ''),
    capturedBy: String(row[10] || ''),
    capturedRole: String(row[11] || ''),
    notes: String(row[12] || ''),
  };
}
function syncRegisterCustomerToPortal_(reg) {
  const cSheet = getCustomersSheet_();
  const lr = cSheet.getLastRow();
  const rows = lr > 1 ? cSheet.getRange(2, 1, lr - 1, CUSTOMER_HEADERS.length).getValues() : [];
  let targetRow = -1;
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toLowerCase() === String(reg.customerCode).trim().toLowerCase()) {
      targetRow = i + 2;
      break;
    }
  }
  const creditOn = reg.creditFacility === 'Approved' && Number(reg.approvedCreditLimit || 0) > 0;
  const creditLim = creditOn ? Number(reg.approvedCreditLimit || 0) : 0;
  const portalStatus = reg.approvalStatus === 'Approved' ? 'Approved' : (reg.approvalStatus === 'Rejected' ? 'Suspended' : 'Pending Approval');
  const defaultNotes = [reg.businessAddress, reg.townCommunity, reg.state, reg.territoryRoute ? 'Route: ' + reg.territoryRoute : ''].filter(Boolean).join(', ');
  if (targetRow > -1) {
    cSheet.getRange(targetRow, 2, 1, 3).setValues([[reg.businessName, reg.phone, reg.email]]);
    cSheet.getRange(targetRow, 6, 1, 2).setValues([[portalStatus, defaultNotes]]);
    cSheet.getRange(targetRow, 13, 1, 2).setValues([[creditOn ? 'TRUE' : 'FALSE', creditLim]]);
    return { created: false, plainPin: '' };
  } else {
    const plainPin = String(Math.floor(100000 + Math.random() * 900000));
    cSheet.appendRow([
      reg.customerCode,
      reg.businessName,
      reg.phone,
      reg.email,
      hashSecret_(plainPin),
      portalStatus,
      defaultNotes,
      new Date().toISOString(),
      'TRUE', 'Auto', '', 'TRUE',
      creditOn ? 'TRUE' : 'FALSE',
      creditLim,
      7,
      0
    ]);
    return { created: true, plainPin: plainPin };
  }
}



// ============================================================================
// IT HELP DESK & MAINTENANCE HELP DESK (STAFF ISSUE REPORTING & TRACKING)
// ============================================================================

function getHelpDeskSheet_() {
  const sh = getOrCreateSheet_(SHEETS.HELP_DESK, HELP_DESK_HEADERS, []);
  ensureSheetColumns_(sh, HELP_DESK_HEADERS);
  return sh;
}

function getOrCreateHelpDeskFolder_() {
  const folders = DriveApp.getFoldersByName(HELPDESK_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(HELPDESK_FOLDER_NAME);
}

function saveHelpDeskFileToDrive_(base64Data, mimeType, fileName, ticketId) {
  return saveFileToFolder_(getOrCreateHelpDeskFolder_(), base64Data, mimeType, fileName || 'helpdesk_evidence', ticketId);
}

function rowToHelpDeskTicket_(row) {
  let activity = [];
  try { activity = row[24] ? JSON.parse(row[24]) : []; } catch (e) { activity = []; }
  return {
    ticketId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    deskType: String(row[2] || 'IT Help Desk'),
    category: String(row[3] || ''),
    priority: String(row[4] || 'Medium'),
    slaDueAt: String(row[5] || ''),
    subject: String(row[6] || ''),
    description: String(row[7] || ''),
    locationRef: String(row[8] || ''),
    equipmentId: String(row[9] || ''),
    evidenceUrl: String(row[10] || ''),
    reporterStaffId: String(row[11] || ''),
    reporterName: String(row[12] || ''),
    reporterRole: String(row[13] || ''),
    reporterContact: String(row[14] || ''),
    status: String(row[15] || 'Open'),
    assignedTech: String(row[16] || ''),
    assignedRole: String(row[17] || ''),
    linkedWorkOrderId: String(row[18] || ''),
    resolutionSummary: String(row[19] || ''),
    rootCause: String(row[20] || ''),
    resolvedBy: String(row[21] || ''),
    resolvedAt: String(row[22] || ''),
    staffRating: row[23] === '' || row[23] === undefined ? '' : Number(row[23]),
    activity: activity,
  };
}

function createHelpDeskRow_(opts) {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const deskType = String(opts.deskType || 'IT Help Desk') === 'Maintenance Help Desk'
    ? 'Maintenance Help Desk'
    : 'IT Help Desk';
  const prefix = deskType === 'Maintenance Help Desk' ? 'MHD' : 'IT';
  const ticketId = `${prefix}-${nowIso.slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
  const priority = ['Critical', 'High', 'Medium', 'Low'].indexOf(String(opts.priority || '')) > -1
    ? String(opts.priority)
    : 'Medium';
  const slaDueAt = computeSlaDueIso_(priority, nowMs);
  const category = String(opts.category || (deskType === 'IT Help Desk' ? 'Portal Login / PIN / MFA Issue' : 'Equipment Fault / Repair')).trim();
  const subject = String(opts.subject || '').trim() || `${category} — ${opts.reporterName || 'Staff'}`;
  const description = String(opts.description || '').trim();
  const locationRef = String(opts.locationRef || '').trim();
  const equipmentId = String(opts.equipmentId || '').trim();
  const assignedRole = deskType === 'Maintenance Help Desk' ? 'Maintenance' : 'ITSupport';

  const evidenceUrl = opts.evidenceBase64
    ? saveHelpDeskFileToDrive_(opts.evidenceBase64, opts.evidenceMimeType, opts.evidenceName, ticketId)
    : '';

  const repName = String(opts.reporterName || 'Staff Member').trim();
  const repRole = String(opts.reporterRole || 'Staff').trim();
  const repId = String(opts.reporterStaffId || '').trim();
  const repContact = String(opts.reporterContact || '').trim();

  const initialActivity = [{
    at: nowIso,
    actor: repName,
    role: repRole,
    type: 'CREATED',
    note: `Logged ${deskType} ticket [${category} / ${priority}]${locationRef ? ' at ' + locationRef : ''}.`,
  }];

  const rowData = [
    ticketId, nowIso, deskType, category, priority, slaDueAt,
    subject, description, locationRef, equipmentId, evidenceUrl,
    repId, repName, repRole, repContact,
    'Open', '', assignedRole, '', '', '', '', '', '',
    JSON.stringify(initialActivity)
  ];
  getHelpDeskSheet_().appendRow(rowData);
  logAudit_(repName, repRole, 'HELPDESK_TICKET_CREATED', `${ticketId} [${deskType} / ${priority}] ${category}: ${subject}`);
  return rowToHelpDeskTicket_(rowData);
}

// ============================================================================
// REAL-TIME AUTOMATED DATABASE BACKUP ENGINE (GOOGLE DRIVE + EMAIL + EXTERNAL)
// ============================================================================

function getBackupLogsSheet_() {
  const sh = getOrCreateSheet_(SHEETS.BACKUP_LOGS, BACKUP_LOG_HEADERS, []);
  ensureSheetColumns_(sh, BACKUP_LOG_HEADERS);
  return sh;
}

function getOrCreateBackupFolder_() {
  const folders = DriveApp.getFoldersByName(BACKUP_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(BACKUP_FOLDER_NAME);
}

function rowToBackupLog_(row) {
  return {
    backupId: String(row[0] || ''),
    timestamp: String(row[1] || ''),
    triggerType: String(row[2] || 'Manual'),
    format: String(row[3] || 'json_and_xlsx'),
    sheetsCount: Number(row[4] || 0),
    totalRows: Number(row[5] || 0),
    fileSizeKb: Number(row[6] || 0),
    checksum: String(row[7] || ''),
    driveUrl: String(row[8] || ''),
    hostEmail: String(row[9] || ''),
    emailDelivered: String(row[10] || 'No'),
    externalStatus: String(row[11] || 'Not Configured'),
    status: String(row[12] || 'Success'),
    triggeredBy: String(row[13] || ''),
    notes: String(row[14] || ''),
  };
}

function readBackupConfig_() {
  const s = readSettingsMap_();
  const props = PropertiesService.getScriptProperties();
  let activeTriggersCount = 0;
  try {
    activeTriggersCount = ScriptApp.getProjectTriggers().filter(t => {
      const fn = t.getHandlerFunction();
      return fn === 'runScheduledDatabaseBackup' || fn === 'runRealtimeBackupCheck' || fn === 'onDatabaseChangeTrigger';
    }).length;
  } catch (e) {}
  let folderUrl = '';
  try { folderUrl = getOrCreateBackupFolder_().getUrl(); } catch (e) {}
  return {
    hostEmail: String(s.backupHostEmail || '').trim(),
    notifyEmails: String(s.backupNotifyEmails || '').trim(),
    hostRole: String(s.backupHostRole || 'Editor').trim() || 'Editor',
    realtimeEnabled: s.backupRealtimeEnabled === undefined ? true : isTrue_(s.backupRealtimeEnabled),
    schedule: String(s.backupSchedule || 'every_15m').trim() || 'every_15m',
    format: String(s.backupFormat || 'json_and_xlsx').trim() || 'json_and_xlsx',
    sendEmail: s.backupSendEmail === undefined ? true : isTrue_(s.backupSendEmail),
    retentionCount: Math.max(5, parseInt(s.backupRetentionCount, 10) || 30),
    externalWebhookUrl: String(s.backupExternalWebhookUrl || '').trim(),
    hasExternalApiKey: Boolean(props.getProperty('BACKUP_EXTERNAL_API_KEY')),
    activeTriggersCount: activeTriggersCount,
    dirtyFlag: props.getProperty('BACKUP_DIRTY_FLAG') === 'TRUE',
    pendingChanges: parseInt(props.getProperty('BACKUP_PENDING_CHANGES') || '0', 10) || 0,
    lastMutationAt: String(props.getProperty('BACKUP_LAST_MUTATION_AT') || ''),
    lastMutationAction: String(props.getProperty('BACKUP_LAST_MUTATION_ACTION') || ''),
    lastBackupAt: String(props.getProperty('BACKUP_LAST_RUN_AT') || ''),
    lastBackupStatus: String(props.getProperty('BACKUP_LAST_STATUS') || ''),
    folderUrl: folderUrl,
  };
}

function shareBackupFolderWithHost_(folder, hostEmail, hostRole) {
  const cleanEmail = String(hostEmail || '').trim();
  if (!cleanEmail || cleanEmail.indexOf('@') === -1) return { shared: false, note: 'No host email assigned' };
  try {
    if (String(hostRole || 'Editor').toLowerCase() === 'viewer') {
      folder.addViewer(cleanEmail);
    } else {
      folder.addEditor(cleanEmail);
    }
    return { shared: true, note: `Shared Drive folder (${hostRole || 'Editor'}) with ${cleanEmail}` };
  } catch (e) {
    return { shared: false, note: `External non-Google email (${cleanEmail}) — receives email backup delivery` };
  }
}

function buildFullDatabaseSnapshot_(backupId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheets = ss.getSheets();
  const dbSheets = {};
  let totalRows = 0;
  let sheetsCount = 0;

  sheets.forEach(sh => {
    const name = sh.getName();
    if (name === SHEETS.BACKUP_LOGS) return;
    const lr = sh.getLastRow();
    const lc = sh.getLastColumn();
    sheetsCount++;
    if (lr === 0 || lc === 0) {
      dbSheets[name] = { headers: [], rowCount: 0, rows: [] };
      return;
    }
    const vals = sh.getRange(1, 1, lr, lc).getValues();
    const headers = vals[0].map(h => String(h === null || h === undefined ? '' : h));
    const dataRows = vals.slice(1).map(r => r.map(cell => (cell instanceof Date ? cell.toISOString() : cell)));
    totalRows += dataRows.length;
    dbSheets[name] = {
      headers: headers,
      rowCount: dataRows.length,
      rows: dataRows,
    };
  });

  const snapshot = {
    backupId: backupId,
    generatedAt: new Date().toISOString(),
    spreadsheetName: ss.getName(),
    spreadsheetId: ss.getId(),
    sheetsCount: sheetsCount,
    totalRows: totalRows,
    sheets: dbSheets,
  };
  const jsonStr = JSON.stringify(snapshot);
  const checksum = bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, jsonStr, Utilities.Charset.UTF_8)).slice(0, 32).toUpperCase();
  return { snapshot, jsonStr, checksum, sheetsCount, totalRows };
}

function pruneOldBackupFiles_(folder, retentionCount) {
  try {
    const keep = Math.max(5, parseInt(retentionCount, 10) || 30);
    const files = [];
    const it = folder.getFiles();
    while (it.hasNext()) {
      const f = it.next();
      files.push({ file: f, created: f.getDateCreated().getTime() });
    }
    if (files.length <= keep) return 0;
    files.sort((a, b) => b.created - a.created);
    let pruned = 0;
    for (let i = keep; i < files.length; i++) {
      files[i].file.setTrashed(true);
      pruned++;
    }
    return pruned;
  } catch (e) {
    return 0;
  }
}

function executeDatabaseBackup_(triggerType, actorName, actorRole, extraNotes) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { status: 'skipped', message: 'Another backup is already running.' };
  }
  try {
    const cfg = readBackupConfig_();
    const s = readSettingsMap_();
    const bizName = s.businessName || 'Finger Chops Ventures';
    const nowIso = new Date().toISOString();
    const stamp = nowIso.replace(/[-:T]/g, '').slice(0, 14);
    const backupId = 'BKP-' + stamp + '-' + Math.floor(100 + Math.random() * 900);

    const snap = buildFullDatabaseSnapshot_(backupId);
    const folder = getOrCreateBackupFolder_();
    const shareRes = cfg.hostEmail ? shareBackupFolderWithHost_(folder, cfg.hostEmail, cfg.hostRole) : { shared: false, note: '' };

    // 1. Save Compressed JSON Backup (.zip) to Google Drive
    const jsonBlob = Utilities.newBlob(snap.jsonStr, 'application/json', `${backupId}_database.json`);
    const zipBlob = Utilities.zip([jsonBlob], `${backupId}_FingerChops_DB.zip`);
    let driveFile = null;
    let xlsxFile = null;

    if (cfg.format !== 'xlsx_only') {
      driveFile = folder.createFile(zipBlob);
    }

    // 2. Also export native Excel (.xlsx) Workbook to Google Drive if requested
    if (cfg.format === 'json_and_xlsx' || cfg.format === 'xlsx_only') {
      try {
        const ssId = SpreadsheetApp.getActiveSpreadsheet().getId();
        const exportUrl = `https://docs.google.com/spreadsheets/d/${ssId}/export?format=xlsx`;
        const resp = UrlFetchApp.fetch(exportUrl, {
          headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
          muteHttpExceptions: true,
        });
        if (resp.getResponseCode() === 200) {
          const xBlob = resp.getBlob().setName(`${backupId}_FingerChops_Workbook.xlsx`);
          xlsxFile = folder.createFile(xBlob);
        }
      } catch (xErr) {
        Logger.log('XLSX export skipped: ' + xErr.message);
      }
    }

    const primaryFile = xlsxFile || driveFile;
    const driveUrl = primaryFile ? primaryFile.getUrl() : folder.getUrl();
    const fileSizeKb = Math.round(((zipBlob.getBytes().length + (xlsxFile ? xlsxFile.getSize() : 0)) / 1024) * 10) / 10;

    // 3. Prune old snapshots per retention policy
    const prunedCount = pruneOldBackupFiles_(folder, cfg.retentionCount * (cfg.format === 'json_and_xlsx' ? 2 : 1));

    // 4. Send Backup Notification & Attachment to Assigned Host Email
    let emailDelivered = 'Disabled';
    if (cfg.sendEmail && cfg.hostEmail) {
      try {
        const subject = `[${bizName}] Database Backup ${backupId} (${triggerType})`;
        const body =
          `Automated Database Backup Completed — ${bizName}

` +
          `• Backup ID       : ${backupId}
` +
          `• Timestamp (UTC) : ${nowIso}
` +
          `• Trigger Type    : ${triggerType}
` +
          `• Sheets Backed Up: ${snap.sheetsCount} sheets
` +
          `• Total Records   : ${snap.totalRows.toLocaleString()} rows
` +
          `• Snapshot Size   : ${fileSizeKb} KB
` +
          `• SHA-256 Checksum: ${snap.checksum}
` +
          `• Drive Host File : ${driveUrl}
` +
          `• Backup Folder   : ${folder.getUrl()}
` +
          (shareRes.note ? `• Drive Access    : ${shareRes.note}
` : '') +
          (extraNotes ? `• Notes           : ${extraNotes}
` : '') +
          `
This backup is hosted in Google Drive under "${BACKUP_FOLDER_NAME}" and assigned to ${cfg.hostEmail}.`;

        const mailOpts = {};
        if (cfg.notifyEmails) mailOpts.cc = cfg.notifyEmails;
        if (zipBlob.getBytes().length < 18 * 1024 * 1024) {
          mailOpts.attachments = [zipBlob];
        }
        MailApp.sendEmail(cfg.hostEmail, subject, body, mailOpts);
        emailDelivered = `Sent to ${cfg.hostEmail}${cfg.notifyEmails ? ' (+CC)' : ''}`;
      } catch (mErr) {
        emailDelivered = 'Email Error: ' + String(mErr.message || mErr).slice(0, 80);
      }
    } else if (!cfg.hostEmail) {
      emailDelivered = 'No Host Email Set';
    }

    // 5. Push Snapshot to External System Webhook (AWS S3 / Cloudflare R2 / NAS / Cloud Endpoint)
    let externalStatus = 'Not Configured';
    if (cfg.externalWebhookUrl) {
      try {
        const extApiKey = PropertiesService.getScriptProperties().getProperty('BACKUP_EXTERNAL_API_KEY') || '';
        const extHeaders = { 'X-Backup-ID': backupId, 'X-Backup-Checksum': snap.checksum };
        if (extApiKey) extHeaders['Authorization'] = 'Bearer ' + extApiKey;
        const extPayload = {
          backupId: backupId,
          timestamp: nowIso,
          businessName: bizName,
          triggerType: triggerType,
          hostEmail: cfg.hostEmail,
          sheetsCount: snap.sheetsCount,
          totalRows: snap.totalRows,
          checksum: snap.checksum,
          driveUrl: driveUrl,
          database: snap.snapshot,
        };
        const extResp = UrlFetchApp.fetch(cfg.externalWebhookUrl, {
          method: 'post',
          contentType: 'application/json',
          headers: extHeaders,
          payload: JSON.stringify(extPayload),
          muteHttpExceptions: true,
        });
        const code = extResp.getResponseCode();
        externalStatus = code >= 200 && code < 300 ? `Synced (HTTP ${code})` : `Failed (HTTP ${code})`;
      } catch (extErr) {
        externalStatus = 'Error: ' + String(extErr.message || extErr).slice(0, 80);
      }
    }

    // 6. Record in Backup_Logs & clear dirty state
    const notesCombined = [extraNotes || '', prunedCount > 0 ? `Pruned ${prunedCount} old file(s)` : ''].filter(Boolean).join(' • ');
    const logRow = [
      backupId, nowIso, triggerType, cfg.format, snap.sheetsCount, snap.totalRows,
      fileSizeKb, snap.checksum, driveUrl, cfg.hostEmail || 'Owner Drive Only',
      emailDelivered, externalStatus, 'Success',
      `${actorName || 'System'} (${actorRole || 'Automation'})`, notesCombined
    ];
    getBackupLogsSheet_().appendRow(logRow);

    const props = PropertiesService.getScriptProperties();
    props.setProperties({
      BACKUP_DIRTY_FLAG: 'FALSE',
      BACKUP_PENDING_CHANGES: '0',
      BACKUP_LAST_RUN_AT: nowIso,
      BACKUP_LAST_STATUS: 'Success',
    });

    logAudit_(actorName || 'Backup Engine', actorRole || 'Automation', 'DATABASE_BACKUP', `${backupId} [${triggerType}] ${snap.sheetsCount} sheets, ${snap.totalRows} rows (${fileSizeKb} KB) -> ${cfg.hostEmail || 'Drive'}`);
    return { status: 'success', record: rowToBackupLog_(logRow), folderUrl: folder.getUrl() };
  } finally {
    lock.releaseLock();
  }
}

function markDatabaseDirty_(actionName) {
  try {
    const props = PropertiesService.getScriptProperties();
    const cur = parseInt(props.getProperty('BACKUP_PENDING_CHANGES') || '0', 10) || 0;
    props.setProperties({
      BACKUP_DIRTY_FLAG: 'TRUE',
      BACKUP_PENDING_CHANGES: String(cur + 1),
      BACKUP_LAST_MUTATION_AT: new Date().toISOString(),
      BACKUP_LAST_MUTATION_ACTION: String(actionName || 'update'),
    });
  } catch (e) {}
}

function installBackupTriggers_(schedule, realtimeEnabled) {
  const existing = ScriptApp.getProjectTriggers();
  existing.forEach(t => {
    const fn = t.getHandlerFunction();
    if (fn === 'runScheduledDatabaseBackup' || fn === 'runRealtimeBackupCheck' || fn === 'onDatabaseChangeTrigger') {
      ScriptApp.deleteTrigger(t);
    }
  });

  let created = 0;
  if (realtimeEnabled) {
    ScriptApp.newTrigger('runRealtimeBackupCheck').timeBased().everyMinutes(15).create();
    created++;
    try {
      ScriptApp.newTrigger('onDatabaseChangeTrigger').forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet()).onChange().create();
      created++;
    } catch (e) {}
  }

  if (schedule === 'hourly') {
    ScriptApp.newTrigger('runScheduledDatabaseBackup').timeBased().everyHours(1).create();
    created++;
  } else if (schedule === 'every_6h') {
    ScriptApp.newTrigger('runScheduledDatabaseBackup').timeBased().everyHours(6).create();
    created++;
  } else if (schedule === 'daily') {
    ScriptApp.newTrigger('runScheduledDatabaseBackup').timeBased().everyDays(1).atHour(23).create();
    created++;
  }
  return created;
}

// Installable Trigger Handlers (invoked automatically by Google Apps Script)
function onDatabaseChangeTrigger(e) {
  markDatabaseDirty_('sheet_change_' + String((e && e.changeType) || 'edit'));
}

function runRealtimeBackupCheck() {
  const cfg = readBackupConfig_();
  if (!cfg.realtimeEnabled) return;
  if (!cfg.dirtyFlag && cfg.pendingChanges <= 0) return;
  executeDatabaseBackup_('Real-Time Auto', 'Auto-Backup Engine', 'Automation', `Synced ${cfg.pendingChanges} recent change(s) (${cfg.lastMutationAction || 'live update'})`);
}

function runScheduledDatabaseBackup() {
  const cfg = readBackupConfig_();
  executeDatabaseBackup_(`Scheduled (${cfg.schedule})`, 'Auto-Backup Engine', 'Automation', 'Periodic full database snapshot');
}

function getStaffSheet_() {
  const props = PropertiesService.getScriptProperties();
  const initUser = props.getProperty('INITIAL_ADMIN_USER') || 'admin';
  const initPin = props.getProperty('INITIAL_ADMIN_PIN') || 'ChangeMe123';
  const initEmail = props.getProperty('INITIAL_ADMIN_EMAIL') || '';
  const sh = getOrCreateSheet_(SHEETS.STAFF, STAFF_HEADERS, [
    ['STF-001', 'Primary Administrator', initUser, 'Admin', hashSecret_(initPin), 'Active', new Date().toISOString(), '', initEmail, '', 'TRUE', 'Auto', '', 'TRUE']
  ]);
  ensureSheetColumns_(sh, STAFF_HEADERS);
  return sh;
}

function getOrCreateReceiptFolder_() {
  const folders = DriveApp.getFoldersByName(RECEIPT_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(RECEIPT_FOLDER_NAME);
}

function getOrCreateWaybillFolder_() {
  const folders = DriveApp.getFoldersByName(WAYBILL_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(WAYBILL_FOLDER_NAME);
}

function getOrCreateExpenseFolder_() {
  const folders = DriveApp.getFoldersByName(EXPENSE_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(EXPENSE_FOLDER_NAME);
}

function getOrCreateSupportFolder_() {
  const folders = DriveApp.getFoldersByName(SUPPORT_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(SUPPORT_FOLDER_NAME);
}

function saveFileToFolder_(folder, base64Data, mimeType, fileName, prefixId) {
  if (!base64Data) return '';
  const cleanBase64 = base64Data.indexOf(',') > -1 ? base64Data.split(',')[1] : base64Data;
  const decoded = Utilities.base64Decode(cleanBase64);
  const safeName = `${prefixId}_${fileName || 'attachment'}`;
  const blob = Utilities.newBlob(decoded, mimeType || 'application/octet-stream', safeName);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}

function saveReceiptToDrive_(base64Data, mimeType, fileName, orderId) {
  return saveFileToFolder_(getOrCreateReceiptFolder_(), base64Data, mimeType, fileName || 'receipt', orderId);
}

function saveWaybillToDrive_(base64Data, mimeType, fileName, txnId) {
  return saveFileToFolder_(getOrCreateWaybillFolder_(), base64Data, mimeType, fileName || 'waybill', txnId);
}

function saveExpenseVoucherToDrive_(base64Data, mimeType, fileName, expId) {
  return saveFileToFolder_(getOrCreateExpenseFolder_(), base64Data, mimeType, fileName || 'voucher', expId);
}

function saveSupportEvidenceToDrive_(base64Data, mimeType, fileName, ticketId) {
  return saveFileToFolder_(getOrCreateSupportFolder_(), base64Data, mimeType, fileName || 'evidence', ticketId);
}

function logAudit_(actor, role, action, details) {
  try {
    getAuditSheet_().appendRow([new Date().toISOString(), actor || 'System', role || 'System', action, details || '']);
  } catch (e) {}
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function isTrue_(val) {
  const s = String(val === null || val === undefined ? '' : val).trim().toUpperCase();
  return s === 'TRUE' || s === 'YES' || s === '1';
}

function maskEmail_(email) {
  const s = String(email || '').trim();
  const parts = s.split('@');
  if (parts.length !== 2) return s;
  const name = parts[0];
  const visible = name.length <= 2 ? name.charAt(0) : name.slice(0, 2);
  return `${visible}***@${parts[1]}`;
}

function maskPhone_(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  if (d.length < 6) return '***';
  return `${d.slice(0, 3)}****${d.slice(-4)}`;
}

function verifyApiSecret_(providedSecret) {
  const configured = PropertiesService.getScriptProperties().getProperty('API_SECRET');
  if (!configured) return true;
  return constantTimeEqual_(String(providedSecret || ''), String(configured));
}

function createStaffToken_(staffUser) {
  const token = Utilities.getUuid() + '-' + Utilities.getUuid();
  const sessionObj = {
    staffId: staffUser.staffId,
    fullName: staffUser.fullName,
    username: staffUser.username,
    role: staffUser.role,
    issuedAt: Date.now(),
  };
  CacheService.getScriptCache().put('STAFF_TOK_' + token, JSON.stringify(sessionObj), SESSION_TTL_SECONDS);
  return token;
}

function revokeStaffSessions_(staffId) {
  if (!staffId) return;
  CacheService.getScriptCache().put('STAFF_REV_' + staffId, String(Date.now()), SESSION_TTL_SECONDS);
}

function verifyStaffToken_(token, requiredRole) {
  if (!token) return null;
  const cache = CacheService.getScriptCache();
  const raw = cache.get('STAFF_TOK_' + token);
  if (!raw) return null;
  const session = JSON.parse(raw);
  const revokedAt = cache.get('STAFF_REV_' + session.staffId);
  if (revokedAt && Number(revokedAt) > Number(session.issuedAt || 0)) {
    cache.remove('STAFF_TOK_' + token);
    return null;
  }
  if (requiredRole && session.role !== requiredRole) return null;
  return session;
}

function normalizeDigits_(val) {
  let d = String(val || '').replace(/\D/g, '');
  if (d.startsWith('234') && d.length === 13) d = '0' + d.slice(3);
  return d;
}

function readSettingsMap_() {
  const sheet = getSettingsSheet_();
  const lr = sheet.getLastRow();
  const map = {};
  if (lr > 1) {
    const rows = sheet.getRange(2, 1, lr - 1, 2).getValues();
    rows.forEach(r => {
      if (r[0]) map[String(r[0]).trim()] = String(r[1] === null || r[1] === undefined ? '' : r[1]).trim();
    });
  }
  return map;
}

function readProductsList_() {
  const sheet = getProductsSheet_();
  const lr = sheet.getLastRow();
  if (lr <= 1) return [];
  return sheet.getRange(2, 1, lr - 1, PRODUCT_HEADERS.length).getValues().map(r => ({
    id: String(r[0] || ''),
    name: String(r[1] || ''),
    price: Number(r[2] || 0),
    tag: String(r[3] || ''),
    unit: String(r[4] || 'loaf'),
    active: String(r[5]).toUpperCase() !== 'FALSE',
  }));
}

function rowToOrder_(row) {
  let parsedItems = [];
  try { parsedItems = row[17] ? JSON.parse(row[17]) : []; } catch (e) { parsedItems = []; }
  const totalAmount = Number(row[10] || 0);
  const paymentType = String(row[19] || 'Bank Transfer').trim() || 'Bank Transfer';
  const isCredit = paymentType === 'Credit Purchase';
  const isCounterPay = paymentType === 'Pay at Counter' || paymentType === 'Pay at Pickup';
  const creditApprovalStatus = String(row[21] || (isCredit ? 'Pending Credit Approval' : 'N/A')).trim();
  const amountPaid = row[23] !== '' && row[23] !== undefined
    ? Number(row[23] || 0)
    : ((isCredit || isCounterPay) ? 0 : totalAmount);
  const balanceDue = row[24] !== '' && row[24] !== undefined
    ? Number(row[24] || 0)
    : ((isCredit || isCounterPay) && creditApprovalStatus !== 'Credit Rejected' ? Math.max(0, totalAmount - amountPaid) : 0);
  const creditPaymentStatus = String(row[25] || (
    isCounterPay
      ? (balanceDue <= 0 ? 'Paid at Counter' : (amountPaid > 0 ? 'Partially Paid' : 'Awaiting Counter Payment'))
      : (!isCredit ? 'Paid' : (creditApprovalStatus === 'Credit Rejected' ? 'Cancelled' : (balanceDue <= 0 ? 'Settled' : (amountPaid > 0 ? 'Partially Paid' : 'Unpaid'))))
  )).trim();

  return {
    orderId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    customerName: String(row[2] || ''),
    phone: String(row[3] || ''),
    email: String(row[4] || ''),
    pickupDate: String(row[5] || ''),
    pickupTime: String(row[6] || ''),
    notifyChannels: String(row[7] || '').split(',').map(s => s.trim()).filter(Boolean),
    itemsSummary: String(row[8] || ''),
    totalUnits: Number(row[9] || 0),
    totalAmount: totalAmount,
    paymentRef: String(row[11] || ''),
    receiptUrl: String(row[12] || ''),
    status: String(row[13] || 'Pending Verification'),
    lastNotifiedAt: String(row[14] || ''),
    lastNotifiedVia: String(row[15] || ''),
    notes: String(row[16] || ''),
    items: parsedItems,
    customerCode: String(row[18] || ''),
    paymentType: paymentType,
    creditDueDate: String(row[20] || '').trim(),
    creditApprovalStatus: creditApprovalStatus,
    creditApprovedBy: String(row[22] || '').trim(),
    amountPaid: amountPaid,
    balanceDue: balanceDue,
    creditPaymentStatus: creditPaymentStatus,
    orderSource: String(row[26] || 'Customer Self-Service').trim() || 'Customer Self-Service',
    placedByStaff: String(row[27] || '').trim(),
    placedByRole: String(row[28] || '').trim(),
  };
}

function rowToCreditPayment_(row) {
  return {
    paymentId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    paymentDate: String(row[2] || ''),
    orderId: String(row[3] || ''),
    customerCode: String(row[4] || ''),
    customerName: String(row[5] || ''),
    amountPaid: Number(row[6] || 0),
    paymentMethod: String(row[7] || 'Bank Transfer'),
    paymentRef: String(row[8] || ''),
    receiptUrl: String(row[9] || ''),
    recordedBy: String(row[10] || ''),
    recordedRole: String(row[11] || ''),
    glEntryId: String(row[12] || ''),
    notes: String(row[13] || ''),
  };
}

function rowToCashierPayment_(row) {
  let splitLegs = [];
  try { splitLegs = row[20] ? JSON.parse(row[20]) : []; } catch (e) { splitLegs = []; }
  return {
    receiptId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    paymentDate: String(row[2] || ''),
    orderId: String(row[3] || ''),
    customerCode: String(row[4] || ''),
    customerName: String(row[5] || ''),
    phone: String(row[6] || ''),
    orderTotal: Number(row[7] || 0),
    amountPaidNow: Number(row[8] || 0),
    paymentSummary: String(row[9] || ''),
    cashTendered: Number(row[10] || 0),
    changeGiven: Number(row[11] || 0),
    paymentRef: String(row[12] || ''),
    receiptUrl: String(row[13] || ''),
    counterShift: String(row[14] || 'Morning Shift'),
    cashierName: String(row[15] || ''),
    cashierRole: String(row[16] || 'Cashier'),
    status: String(row[17] || 'Posted'),
    glEntryId: String(row[18] || ''),
    notes: String(row[19] || ''),
    splitLegs: splitLegs,
  };
}

function getCashierPaidSummaryByOrder_() {
  const sheet = getCashierPaymentsSheet_();
  const lr = sheet.getLastRow();
  const map = {};
  if (lr > 1) {
    sheet.getRange(2, 1, lr - 1, CASHIER_PAYMENT_HEADERS.length).getValues().forEach(r => {
      const p = rowToCashierPayment_(r);
      if (p.status !== 'Posted' || !p.orderId) return;
      if (!map[p.orderId]) map[p.orderId] = { totalPaid: 0, count: 0 };
      map[p.orderId].totalPaid = Math.round((map[p.orderId].totalPaid + p.amountPaidNow) * 100) / 100;
      map[p.orderId].count += 1;
    });
  }
  return map;
}

function addDaysIso_(baseIso, days) {
  const clean = String(baseIso || '').slice(0, 10);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(clean) ? new Date(clean + 'T00:00:00Z') : new Date();
  d.setUTCDate(d.getUTCDate() + Math.max(0, parseInt(days, 10) || 0));
  return d.toISOString().slice(0, 10);
}

function computeCustomerCreditSummary_(customerCode) {
  const code = String(customerCode || '').trim().toLowerCase();
  if (!code) return { creditUsed: 0, overdueAmount: 0, overdueCount: 0, unpaidOrders: [] };
  const oSheet = getOrdersSheet_();
  const oLr = oSheet.getLastRow();
  if (oLr <= 1) return { creditUsed: 0, overdueAmount: 0, overdueCount: 0, unpaidOrders: [] };
  const todayIso = new Date().toISOString().slice(0, 10);
  let creditUsed = 0;
  let overdueAmount = 0;
  let overdueCount = 0;
  const unpaidOrders = [];

  oSheet.getRange(2, 1, oLr - 1, ORDER_HEADERS.length).getValues().forEach(r => {
    const o = rowToOrder_(r);
    if (o.customerCode.toLowerCase() !== code) return;
    if (o.paymentType !== 'Credit Purchase') return;
    if (o.creditApprovalStatus === 'Credit Rejected') return;
    if (o.balanceDue > 0) {
      creditUsed = Math.round((creditUsed + o.balanceDue) * 100) / 100;
      const isOverdue = Boolean(o.creditDueDate && o.creditDueDate < todayIso && o.creditApprovalStatus === 'Credit Approved');
      if (isOverdue) {
        overdueAmount = Math.round((overdueAmount + o.balanceDue) * 100) / 100;
        overdueCount++;
      }
      unpaidOrders.push({
        orderId: o.orderId,
        pickupDate: o.pickupDate,
        creditDueDate: o.creditDueDate,
        totalAmount: o.totalAmount,
        amountPaid: o.amountPaid,
        balanceDue: o.balanceDue,
        creditApprovalStatus: o.creditApprovalStatus,
        creditPaymentStatus: o.creditPaymentStatus,
        isOverdue: isOverdue,
      });
    }
  });
  return { creditUsed, overdueAmount, overdueCount, unpaidOrders };
}

function syncCustomerCreditUsedCell_(customerCode) {
  const code = String(customerCode || '').trim();
  if (!code) return { creditUsed: 0, overdueAmount: 0, overdueCount: 0, unpaidOrders: [] };
  const summary = computeCustomerCreditSummary_(code);
  const cSheet = getCustomersSheet_();
  const cLr = cSheet.getLastRow();
  if (cLr > 1) {
    const codes = cSheet.getRange(2, 1, cLr - 1, 1).getValues();
    for (let i = 0; i < codes.length; i++) {
      if (String(codes[i][0]).trim().toLowerCase() === code.toLowerCase()) {
        cSheet.getRange(i + 2, 16).setValue(summary.creditUsed);
        break;
      }
    }
  }
  return summary;
}

function rowToMarketerSale_(row) {
  let items = [];
  try { items = row[23] ? JSON.parse(row[23]) : []; } catch (e) { items = []; }
  return {
    recordId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    businessDate: String(row[2] || ''),
    marketerName: String(row[3] || ''),
    marketerStaffId: String(row[4] || ''),
    salesPoint: String(row[5] || ''),
    itemsSummary: String(row[6] || ''),
    totalCollected: Number(row[7] || 0),
    totalPickupValue: Number(row[8] || 0),
    pickupApprovalStatus: String(row[9] || 'Pending Approval'),
    pickupApprovedBy: String(row[10] || ''),
    pickupApprovedAt: String(row[11] || ''),
    pickupNotes: String(row[12] || ''),
    totalSold: Number(row[13] || 0),
    totalReturned: Number(row[14] || 0),
    variance: Number(row[15] || 0),
    expectedSalesValue: Number(row[16] || 0),
    amountRemitted: Number(row[17] || 0),
    remittanceBalance: Number(row[18] || 0),
    returnApprovalStatus: String(row[19] || 'Not Submitted'),
    returnApprovedBy: String(row[20] || ''),
    returnApprovedAt: String(row[21] || ''),
    returnNotes: String(row[22] || ''),
    items: items,
  };
}

function computeStockStatus_(currentStock, reorderLevel, maxLevel) {
  const cur = Number(currentStock || 0);
  const min = Number(reorderLevel || 0);
  const max = Number(maxLevel || 0);
  if (cur <= 0) return 'Out of Stock';
  if (cur <= min) return 'Low Stock';
  if (max > 0 && cur > max) return 'Overstock';
  return 'Healthy';
}

function rowToRawMaterial_(row) {
  const currentStock = Number(row[4] || 0);
  const reorderLevel = Number(row[5] || 0);
  const maxLevel = Number(row[6] || 0);
  const unitCost = Number(row[7] || 0);
  return {
    materialId: String(row[0] || ''),
    materialName: String(row[1] || ''),
    category: String(row[2] || 'General'),
    unit: String(row[3] || 'Unit'),
    currentStock: currentStock,
    reorderLevel: reorderLevel,
    maxLevel: maxLevel,
    unitCost: unitCost,
    stockValue: Number(row[8] !== '' && row[8] !== undefined ? row[8] : currentStock * unitCost),
    stockStatus: String(row[9] || computeStockStatus_(currentStock, reorderLevel, maxLevel)),
    storageLocation: String(row[10] || 'Main Dry Store'),
    lastRestockedAt: String(row[11] || ''),
    active: String(row[12]).toUpperCase() !== 'FALSE',
  };
}

function computeShelfLifeStatus_(expiryDateStr, alertDays) {
  const clean = String(expiryDateStr || '').trim().slice(0, 10);
  if (!clean || !/^\d{4}-\d{2}-\d{2}$/.test(clean)) return { status: 'N/A', daysRemaining: null };
  const todayStr = new Date().toISOString().slice(0, 10);
  const expMs = new Date(clean + 'T00:00:00Z').getTime();
  const todayMs = new Date(todayStr + 'T00:00:00Z').getTime();
  if (isNaN(expMs)) return { status: 'N/A', daysRemaining: null };
  const days = Math.floor((expMs - todayMs) / 86400000);
  const threshold = Math.max(1, Number(alertDays || 30));
  if (days < 0) return { status: 'Expired', daysRemaining: days };
  if (days <= threshold) return { status: 'Expiring Soon', daysRemaining: days };
  return { status: 'Valid', daysRemaining: days };
}

function rowToInventoryTxn_(row) {
  let qaqcChecklist = [];
  try { qaqcChecklist = row[29] ? JSON.parse(row[29]) : []; } catch (e) { qaqcChecklist = []; }
  const txnType = String(row[3] || 'Receive (GRN)');
  const expiryDate = String(row[26] || '').trim();
  const shelfInfo = computeShelfLifeStatus_(expiryDate, 30);
  return {
    txnId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    businessDate: String(row[2] || ''),
    txnType: txnType,
    materialId: String(row[4] || ''),
    materialName: String(row[5] || ''),
    unit: String(row[6] || ''),
    quantity: Number(row[7] || 0),
    unitCost: Number(row[8] || 0),
    totalValue: Number(row[9] || 0),
    counterparty: String(row[10] || ''),
    waybillRef: String(row[11] || ''),
    storageLocation: String(row[12] || ''),
    stockBefore: row[13] === '' || row[13] === undefined ? null : Number(row[13]),
    stockAfter: row[14] === '' || row[14] === undefined ? null : Number(row[14]),
    requestedBy: String(row[15] || ''),
    requestedRole: String(row[16] || ''),
    approvalStatus: String(row[17] || 'Pending Level 1'),
    l1ApprovedBy: String(row[18] || ''),
    l1ApprovedAt: String(row[19] || ''),
    l2ApprovedBy: String(row[20] || ''),
    l2ApprovedAt: String(row[21] || ''),
    notes: String(row[22] || ''),
    waybillUrl: String(row[23] || ''),
    batchLotNo: String(row[24] || ''),
    manufactureDate: String(row[25] || ''),
    expiryDate: expiryDate,
    shelfLifeStatus: String(row[27] || shelfInfo.status || 'N/A'),
    qaqcStatus: String(row[28] || (txnType === 'Receive (GRN)' ? 'N/A' : 'N/A')),
    qaqcChecklist: qaqcChecklist,
    qaqcVettedBy: String(row[30] || ''),
    qaqcVettedAt: String(row[31] || ''),
    qaqcNotes: String(row[32] || ''),
  };
}

function rowToPreMixStock_(row) {
  const cur = Number(row[6] || 0);
  const cost = Number(row[7] || 0);
  return {
    materialId: String(row[0] || ''),
    materialName: String(row[1] || ''),
    category: String(row[2] || 'General'),
    unit: String(row[3] || 'Unit'),
    totalReceived: Number(row[4] || 0),
    totalIssued: Number(row[5] || 0),
    currentStock: cur,
    unitCost: cost,
    stockValue: Number(row[8] !== '' && row[8] !== undefined ? row[8] : cur * cost),
    lastUpdatedAt: String(row[9] || ''),
  };
}

function rowToPreMixReceive_(row) {
  return {
    receiveId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    businessDate: String(row[2] || ''),
    storeTxnId: String(row[3] || ''),
    materialId: String(row[4] || ''),
    materialName: String(row[5] || ''),
    unit: String(row[6] || ''),
    qtyIssuedByStore: Number(row[7] || 0),
    qtyConfirmed: row[8] === '' || row[8] === undefined ? null : Number(row[8]),
    transitVariance: Number(row[9] || 0),
    unitCost: Number(row[10] || 0),
    totalValue: Number(row[11] || 0),
    batchRef: String(row[12] || ''),
    storeApprovedBy: String(row[13] || ''),
    receiptStatus: String(row[14] || 'Pending Receipt'),
    receivedBy: String(row[15] || ''),
    receivedAt: String(row[16] || ''),
    notes: String(row[17] || ''),
  };
}

function rowToPreMixIssue_(row) {
  let ingredients = [];
  try { ingredients = row[18] ? JSON.parse(row[18]) : []; } catch (e) { ingredients = []; }
  return {
    issueId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    businessDate: String(row[2] || ''),
    issueMode: String(row[3] || 'Blended Pre-Mix Batch'),
    batchName: String(row[4] || ''),
    targetProduct: String(row[5] || ''),
    outputQty: Number(row[6] || 0),
    outputUnit: String(row[7] || 'Batch'),
    productionShift: String(row[8] || ''),
    receivingOperator: String(row[9] || ''),
    ingredientsSummary: String(row[10] || ''),
    totalMaterialCost: Number(row[11] || 0),
    preparedBy: String(row[12] || ''),
    preparedRole: String(row[13] || ''),
    approvalStatus: String(row[14] || 'Pending Approval'),
    approvedBy: String(row[15] || ''),
    approvedAt: String(row[16] || ''),
    notes: String(row[17] || ''),
    ingredients: ingredients,
  };
}

function createPreMixIncomingFromStore_(txn, storeApproverLabel) {
  const sheet = getPreMixReceivesSheet_();
  const lr = sheet.getLastRow();
  if (lr > 1) {
    const existing = sheet.getRange(2, 4, lr - 1, 1).getValues();
    for (let i = 0; i < existing.length; i++) {
      if (String(existing[i][0]) === String(txn.txnId)) return; // Already queued
    }
  }
  const dateCompact = String(txn.businessDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  const receiveId = 'PMR-' + dateCompact + '-' + Math.floor(100 + Math.random() * 900);
  sheet.appendRow([
    receiveId,
    new Date().toISOString(),
    txn.businessDate || new Date().toISOString().slice(0, 10),
    txn.txnId,
    txn.materialId,
    txn.materialName,
    txn.unit,
    txn.quantity,
    '', // Qty Confirmed (filled when Pre-Mix operator confirms receipt)
    0,  // Transit Variance
    txn.unitCost,
    txn.totalValue,
    txn.waybillRef || txn.counterparty || '',
    storeApproverLabel || txn.l1ApprovedBy || '',
    'Pending Receipt',
    '',
    '',
    txn.notes || '',
  ]);
}

function creditPreMixStock_(materialId, materialName, unit, qtyToAdd, unitCost) {
  const matSheet = getRawMaterialsSheet_();
  const mLr = matSheet.getLastRow();
  let category = 'General';
  if (mLr > 1) {
    const mRows = matSheet.getRange(2, 1, mLr - 1, 3).getValues();
    for (let i = 0; i < mRows.length; i++) {
      if (String(mRows[i][0]) === String(materialId)) {
        category = String(mRows[i][2] || 'General');
        break;
      }
    }
  }

  const sheet = getPreMixStockSheet_();
  const lr = sheet.getLastRow();
  const nowIso = new Date().toISOString();
  if (lr > 1) {
    const rows = sheet.getRange(2, 1, lr - 1, PREMIX_STOCK_HEADERS.length).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === String(materialId)) {
        const cur = rowToPreMixStock_(rows[i]);
        const nextRec = cur.totalReceived + Number(qtyToAdd);
        const nextStock = cur.currentStock + Number(qtyToAdd);
        const nextCost = Number(unitCost) > 0 ? Number(unitCost) : cur.unitCost;
        const nextVal = nextStock * nextCost;
        sheet.getRange(i + 2, 5, 1, 6).setValues([[nextRec, cur.totalIssued, nextStock, nextCost, nextVal, nowIso]]);
        return nextStock;
      }
    }
  }
  const initStock = Number(qtyToAdd);
  const initCost = Number(unitCost || 0);
  sheet.appendRow([
    materialId, materialName, category, unit,
    initStock, 0, initStock, initCost, initStock * initCost, nowIso
  ]);
  return initStock;
}

function rowToMixingStock_(row) {
  const cur = Number(row[7] || 0);
  const cost = Number(row[8] || 0);
  return {
    itemId: String(row[0] || ''),
    itemName: String(row[1] || ''),
    itemType: String(row[2] || 'Raw Material'),
    sourceUnit: String(row[3] || 'Main Store'),
    unit: String(row[4] || 'Unit'),
    totalReceived: Number(row[5] || 0),
    totalUsed: Number(row[6] || 0),
    currentStock: cur,
    unitCost: cost,
    stockValue: Number(row[9] !== '' && row[9] !== undefined ? row[9] : cur * cost),
    lastUpdatedAt: String(row[10] || ''),
  };
}

function rowToMixingReceive_(row) {
  return {
    receiveId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    businessDate: String(row[2] || ''),
    sourceUnit: String(row[3] || 'Main Store'),
    sourceRefId: String(row[4] || ''),
    itemType: String(row[5] || 'Raw Material'),
    itemId: String(row[6] || ''),
    itemName: String(row[7] || ''),
    unit: String(row[8] || ''),
    qtyIssued: Number(row[9] || 0),
    qtyConfirmed: row[10] === '' || row[10] === undefined ? null : Number(row[10]),
    transitVariance: Number(row[11] || 0),
    unitCost: Number(row[12] || 0),
    totalValue: Number(row[13] || 0),
    sourceApprovedBy: String(row[14] || ''),
    receiptStatus: String(row[15] || 'Pending Receipt'),
    receivedBy: String(row[16] || ''),
    receivedAt: String(row[17] || ''),
    notes: String(row[18] || ''),
  };
}

function rowToMixingBatch_(row) {
  let inputs = [];
  try { inputs = row[21] ? JSON.parse(row[21]) : []; } catch (e) { inputs = []; }
  return {
    doughBatchId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    businessDate: String(row[2] || ''),
    productionShift: String(row[3] || 'Morning Shift'),
    mixerMachine: String(row[4] || ''),
    targetProduct: String(row[5] || ''),
    doughOutputQty: Number(row[6] || 0),
    doughUnit: String(row[7] || 'kg'),
    expectedLoafYield: Number(row[8] || 0),
    mixingTimeMins: Number(row[9] || 0),
    waterQtyLiters: Number(row[10] || 0),
    doughTempC: row[11] === '' || row[11] === undefined ? '' : Number(row[11]),
    inputsSummary: String(row[12] || ''),
    totalInputCost: Number(row[13] || 0),
    preparedBy: String(row[14] || ''),
    preparedRole: String(row[15] || ''),
    approvalStatus: String(row[16] || 'Pending Handover'),
    verifiedBy: String(row[17] || ''),
    verifiedAt: String(row[18] || ''),
    receivingBaker: String(row[19] || ''),
    notes: String(row[20] || ''),
    inputs: inputs,
  };
}

function createMixingIncomingFromStore_(txn, storeApproverLabel) {
  const sheet = getMixingReceivesSheet_();
  const lr = sheet.getLastRow();
  if (lr > 1) {
    const existing = sheet.getRange(2, 4, lr - 1, 4).getValues();
    for (let i = 0; i < existing.length; i++) {
      if (String(existing[i][0]) === 'Main Store' && String(existing[i][1]) === String(txn.txnId) && String(existing[i][3]) === String(txn.materialId)) {
        return 0;
      }
    }
  }
  const dateCompact = String(txn.businessDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  const receiveId = 'MXR-' + dateCompact + '-' + Math.floor(100 + Math.random() * 900);
  sheet.appendRow([
    receiveId,
    new Date().toISOString(),
    txn.businessDate || new Date().toISOString().slice(0, 10),
    'Main Store',
    txn.txnId,
    'Raw Material',
    txn.materialId,
    txn.materialName,
    txn.unit,
    txn.quantity,
    '',
    0,
    txn.unitCost,
    txn.totalValue,
    storeApproverLabel || txn.l1ApprovedBy || '',
    'Pending Receipt',
    '',
    '',
    [txn.counterparty, txn.waybillRef, txn.notes].filter(Boolean).join(' • '),
  ]);
  return 1;
}

function createMixingIncomingFromPreMix_(iss, preMixApproverLabel) {
  const sheet = getMixingReceivesSheet_();
  const lr = sheet.getLastRow();
  const existingKeys = {};
  if (lr > 1) {
    sheet.getRange(2, 4, lr - 1, 4).getValues().forEach(r => {
      existingKeys[String(r[0]) + '|' + String(r[1]) + '|' + String(r[3])] = true;
    });
  }
  const dateCompact = String(iss.businessDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  let added = 0;

  if (iss.issueMode === 'Blended Pre-Mix Batch') {
    const itemId = iss.issueId;
    const key = 'Pre-Mix Unit|' + iss.issueId + '|' + itemId;
    if (existingKeys[key]) return 0;
    const qty = Number(iss.outputQty || 0) > 0 ? Number(iss.outputQty) : 1;
    const unit = iss.outputUnit || 'Batch';
    const totalVal = Number(iss.totalMaterialCost || 0);
    const unitCost = qty > 0 ? Math.round((totalVal / qty) * 100) / 100 : totalVal;
    const receiveId = 'MXR-' + dateCompact + '-' + Math.floor(100 + Math.random() * 900);
    const label = `${iss.batchName}${iss.targetProduct ? ' (' + iss.targetProduct + ')' : ''}`;
    sheet.appendRow([
      receiveId,
      new Date().toISOString(),
      iss.businessDate || new Date().toISOString().slice(0, 10),
      'Pre-Mix Unit',
      iss.issueId,
      'Pre-Mix Batch',
      itemId,
      label,
      unit,
      qty,
      '',
      0,
      unitCost,
      totalVal,
      preMixApproverLabel || iss.approvedBy || '',
      'Pending Receipt',
      '',
      '',
      [iss.ingredientsSummary, iss.notes].filter(Boolean).join(' | '),
    ]);
    return 1;
  }

  // Direct Raw Material Issue from Pre-Mix Unit -> queue each ingredient line
  (iss.ingredients || []).forEach(ing => {
    const key = 'Pre-Mix Unit|' + iss.issueId + '|' + ing.materialId;
    if (existingKeys[key]) return;
    const receiveId = 'MXR-' + dateCompact + '-' + Math.floor(100 + Math.random() * 900);
    sheet.appendRow([
      receiveId,
      new Date().toISOString(),
      iss.businessDate || new Date().toISOString().slice(0, 10),
      'Pre-Mix Unit',
      iss.issueId,
      'Raw Material',
      ing.materialId,
      ing.materialName,
      ing.unit,
      Number(ing.qty || 0),
      '',
      0,
      Number(ing.unitCost || 0),
      Number(ing.lineCost || 0),
      preMixApproverLabel || iss.approvedBy || '',
      'Pending Receipt',
      '',
      '',
      [iss.batchName, iss.notes].filter(Boolean).join(' • '),
    ]);
    existingKeys[key] = true;
    added++;
  });
  return added;
}

function creditMixingStock_(itemId, itemName, itemType, sourceUnit, unit, qtyToAdd, unitCost) {
  const sheet = getMixingStockSheet_();
  const lr = sheet.getLastRow();
  const nowIso = new Date().toISOString();
  if (lr > 1) {
    const rows = sheet.getRange(2, 1, lr - 1, MIXING_STOCK_HEADERS.length).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === String(itemId)) {
        const cur = rowToMixingStock_(rows[i]);
        const nextRec = Math.round((cur.totalReceived + Number(qtyToAdd)) * 1000) / 1000;
        const nextStock = Math.round((cur.currentStock + Number(qtyToAdd)) * 1000) / 1000;
        const nextCost = Number(unitCost) > 0 ? Number(unitCost) : cur.unitCost;
        const nextVal = Math.round(nextStock * nextCost * 100) / 100;
        sheet.getRange(i + 2, 6, 1, 6).setValues([[nextRec, cur.totalUsed, nextStock, nextCost, nextVal, nowIso]]);
        return nextStock;
      }
    }
  }
  const initStock = Number(qtyToAdd);
  const initCost = Number(unitCost || 0);
  sheet.appendRow([
    itemId, itemName, itemType || 'Raw Material', sourceUnit || 'Main Store', unit || 'Unit',
    initStock, 0, initStock, initCost, Math.round(initStock * initCost * 100) / 100, nowIso
  ]);
  return initStock;
}

function rowToBakingBatch_(row) {
  let items = [];
  try { items = row[19] ? JSON.parse(row[19]) : []; } catch (e) { items = []; }
  return {
    batchId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    businessDate: String(row[2] || ''),
    productionShift: String(row[3] || 'Morning Shift'),
    ovenLine: String(row[4] || ''),
    leadBaker: String(row[5] || ''),
    bakerStaffId: String(row[6] || ''),
    linkedPreMixId: String(row[7] || ''),
    preMixRef: String(row[8] || ''),
    itemsSummary: String(row[9] || ''),
    totalSuccessful: Number(row[10] || 0),
    totalRejected: Number(row[11] || 0),
    yieldRate: Number(row[12] || 0),
    wholesaleValue: Number(row[13] || 0),
    totalCrates: Number(row[14] || 0),
    approvalStatus: String(row[15] || 'Pending Verification'),
    verifiedBy: String(row[16] || ''),
    verifiedAt: String(row[17] || ''),
    notes: String(row[18] || ''),
    items: items,
    loggedByRole: String(row[20] || 'Baker'),
  };
}

function rowToFinishedStock_(row) {
  const cur = Number(row[6] || 0);
  const price = Number(row[3] || 0);
  return {
    productId: String(row[0] || ''),
    productName: String(row[1] || ''),
    unit: String(row[2] || 'loaf'),
    price: price,
    totalBaked: Number(row[4] || 0),
    totalReleased: Number(row[5] || 0),
    currentStock: cur,
    stockValue: Number(row[7] !== '' && row[7] !== undefined ? row[7] : cur * price),
    lastBakedAt: String(row[8] || ''),
    lastUpdatedAt: String(row[9] || ''),
  };
}

function creditFinishedGoodsStock_(items) {
  const sheet = getFinishedStockSheet_();
  const lr = sheet.getLastRow();
  const nowIso = new Date().toISOString();
  const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, FINISHED_STOCK_HEADERS.length).getValues() : [];
  const rowLookup = {};
  rows.forEach((r, idx) => {
    const rec = rowToFinishedStock_(r);
    rowLookup[rec.productId] = { rowNum: idx + 2, rec };
  });

  (items || []).forEach(it => {
    const qty = Math.max(0, Number(it.successfulQty || 0));
    if (qty <= 0) return;
    const price = Number(it.price || 0);
    const existing = rowLookup[it.id];
    if (existing) {
      const cur = existing.rec;
      const nextBaked = cur.totalBaked + qty;
      const nextStock = cur.currentStock + qty;
      const effPrice = price > 0 ? price : cur.price;
      const nextVal = nextStock * effPrice;
      sheet.getRange(existing.rowNum, 2, 1, 9).setValues([[
        it.name || cur.productName,
        it.unit || cur.unit || 'loaf',
        effPrice,
        nextBaked,
        cur.totalReleased,
        nextStock,
        nextVal,
        nowIso,
        nowIso,
      ]]);
      cur.totalBaked = nextBaked;
      cur.currentStock = nextStock;
      cur.price = effPrice;
    } else {
      const newRec = [
        it.id,
        it.name,
        it.unit || 'loaf',
        price,
        qty,
        0,
        qty,
        qty * price,
        nowIso,
        nowIso,
      ];
      sheet.appendRow(newRec);
      rowLookup[it.id] = {
        rowNum: sheet.getLastRow(),
        rec: rowToFinishedStock_(newRec),
      };
    }
  });
}

function rowToPackagingQaqc_(row) {
  let items = [];
  try { items = row[20] ? JSON.parse(row[20]) : []; } catch (e) { items = []; }
  return {
    pkgId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    businessDate: String(row[2] || ''),
    bakingBatchId: String(row[3] || ''),
    productionShift: String(row[4] || 'Morning Shift'),
    ovenLine: String(row[5] || ''),
    leadBaker: String(row[6] || ''),
    totalBakedReceived: Number(row[7] || 0),
    totalPerfect: Number(row[8] || 0),
    totalNonPerfect: Number(row[9] || 0),
    totalDamaged: Number(row[10] || 0),
    sortingVariance: Number(row[11] || 0),
    wrapsUsed: Number(row[12] || 0),
    packagingLine: String(row[13] || ''),
    sortingSummary: String(row[14] || ''),
    qaqcStatus: String(row[15] || 'Pending Sorting'),
    sortedBy: String(row[16] || ''),
    qaqcInspector: String(row[17] || ''),
    qaqcApprovedAt: String(row[18] || ''),
    qaqcNotes: String(row[19] || ''),
    items: items,
  };
}

function rowToFgReceive_(row) {
  return {
    receiveId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    businessDate: String(row[2] || ''),
    pkgId: String(row[3] || ''),
    bakingBatchId: String(row[4] || ''),
    productId: String(row[5] || ''),
    productName: String(row[6] || ''),
    grade: String(row[7] || 'Perfect'),
    unit: String(row[8] || 'loaf'),
    qtyIssued: Number(row[9] || 0),
    qtyConfirmed: row[10] === '' || row[10] === undefined ? null : Number(row[10]),
    transitVariance: Number(row[11] || 0),
    unitPrice: Number(row[12] || 0),
    totalValue: Number(row[13] || 0),
    qaqcApprovedBy: String(row[14] || ''),
    receiptStatus: String(row[15] || 'Pending Receipt'),
    receivedBy: String(row[16] || ''),
    receivedAt: String(row[17] || ''),
    notes: String(row[18] || ''),
  };
}

function rowToFgStock_(row) {
  const cur = Number(row[8] || 0);
  const price = Number(row[5] || 0);
  return {
    stockKey: String(row[0] || ''),
    productId: String(row[1] || ''),
    productName: String(row[2] || ''),
    grade: String(row[3] || 'Perfect'),
    unit: String(row[4] || 'loaf'),
    unitPrice: price,
    totalReceived: Number(row[6] || 0),
    totalIssued: Number(row[7] || 0),
    currentStock: cur,
    stockValue: Number(row[9] !== '' && row[9] !== undefined ? row[9] : cur * price),
    lastReceivedAt: String(row[10] || ''),
    lastUpdatedAt: String(row[11] || ''),
  };
}

function rowToFgIssue_(row) {
  let items = [];
  try { items = row[16] ? JSON.parse(row[16]) : []; } catch (e) { items = []; }
  return {
    issueId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    businessDate: String(row[2] || ''),
    destinationSalesUnit: String(row[3] || 'Main Sales Unit'),
    receivingSalesOfficer: String(row[4] || ''),
    itemsSummary: String(row[5] || ''),
    totalPerfectQty: Number(row[6] || 0),
    totalNonPerfectQty: Number(row[7] || 0),
    totalQty: Number(row[8] || 0),
    totalValue: Number(row[9] || 0),
    issuedBy: String(row[10] || ''),
    issuedRole: String(row[11] || ''),
    approvalStatus: String(row[12] || 'Pending Approval'),
    approvedBy: String(row[13] || ''),
    approvedAt: String(row[14] || ''),
    notes: String(row[15] || ''),
    items: items,
  };
}

function rowToSalesReceive_(row) {
  return {
    receiveId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    businessDate: String(row[2] || ''),
    fgIssueId: String(row[3] || ''),
    productId: String(row[4] || ''),
    productName: String(row[5] || ''),
    grade: String(row[6] || 'Perfect'),
    unit: String(row[7] || 'loaf'),
    qtyIssued: Number(row[8] || 0),
    qtyConfirmed: row[9] === '' || row[9] === undefined ? null : Number(row[9]),
    transitVariance: Number(row[10] || 0),
    unitPrice: Number(row[11] || 0),
    totalValue: Number(row[12] || 0),
    fgApprovedBy: String(row[13] || ''),
    receiptStatus: String(row[14] || 'Pending Receipt'),
    receivedBy: String(row[15] || ''),
    receivedAt: String(row[16] || ''),
    notes: String(row[17] || ''),
  };
}

function rowToSalesStock_(row) {
  const cur = Number(row[8] || 0);
  const price = Number(row[5] || 0);
  return {
    stockKey: String(row[0] || ''),
    productId: String(row[1] || ''),
    productName: String(row[2] || ''),
    grade: String(row[3] || 'Perfect'),
    unit: String(row[4] || 'loaf'),
    unitPrice: price,
    totalReceived: Number(row[6] || 0),
    totalReleased: Number(row[7] || 0),
    currentStock: cur,
    stockValue: Number(row[9] !== '' && row[9] !== undefined ? row[9] : cur * price),
    lastUpdatedAt: String(row[10] || ''),
  };
}

function rowToSalesRelease_(row) {
  let items = [];
  try { items = row[22] ? JSON.parse(row[22]) : []; } catch (e) { items = []; }
  return {
    releaseId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    businessDate: String(row[2] || ''),
    recipientType: String(row[3] || 'Customer'),
    recipientName: String(row[4] || ''),
    recipientRef: String(row[5] || ''),
    phone: String(row[6] || ''),
    salesPoint: String(row[7] || 'Main Sales Counter'),
    itemsSummary: String(row[8] || ''),
    totalUnits: Number(row[9] || 0),
    totalAmount: Number(row[10] || 0),
    releaseStatus: String(row[11] || 'Awaiting Cashier Confirmation'),
    preparedBy: String(row[12] || ''),
    paymentMethod: String(row[13] || ''),
    paymentRef: String(row[14] || ''),
    amountConfirmed: Number(row[15] || 0),
    cashierConfirmedBy: String(row[16] || ''),
    cashierConfirmedAt: String(row[17] || ''),
    cashierNotes: String(row[18] || ''),
    releasedBy: String(row[19] || ''),
    releasedAt: String(row[20] || ''),
    releaseNotes: String(row[21] || ''),
    items: items,
  };
}

function createPackagingIncomingFromBaker_(batch, verifierLabel) {
  const sheet = getPackagingQaqcSheet_();
  const lr = sheet.getLastRow();
  if (lr > 1) {
    const existing = sheet.getRange(2, 4, lr - 1, 1).getValues();
    for (let i = 0; i < existing.length; i++) {
      if (String(existing[i][0]) === String(batch.batchId)) return 0;
    }
  }
  const settingsMap = readSettingsMap_();
  const discPct = Math.max(0, Math.min(90, Number(settingsMap.nonPerfectDiscountPct || 20)));
  const dateCompact = String(batch.businessDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  const pkgId = 'PKG-' + dateCompact + '-' + Math.floor(100 + Math.random() * 900);

  const pkgItems = (batch.items || []).filter(it => Number(it.successfulQty || 0) > 0).map(it => {
    const fullPrice = Number(it.price || 0);
    const nonPerfPrice = Math.round(fullPrice * (1 - discPct / 100));
    return {
      id: it.id,
      name: it.name,
      unit: it.unit || 'loaf',
      price: fullPrice,
      nonPerfectPrice: nonPerfPrice,
      receivedQty: Number(it.successfulQty || 0),
      perfectQty: 0,
      nonPerfectQty: 0,
      damagedQty: 0,
      wrapsUsed: 0,
      damageReason: '',
    };
  });
  if (pkgItems.length === 0) return 0;
  const totalReceived = pkgItems.reduce((a, x) => a + x.receivedQty, 0);
  const summary = pkgItems.map(i => `${i.name} (${i.receivedQty} baked awaiting QA/QC)`).join('; ');

  sheet.appendRow([
    pkgId,
    new Date().toISOString(),
    batch.businessDate || new Date().toISOString().slice(0, 10),
    batch.batchId,
    batch.productionShift || 'Morning Shift',
    batch.ovenLine || '',
    batch.leadBaker || '',
    totalReceived,
    0,
    0,
    0,
    0,
    0,
    '',
    summary,
    'Pending Sorting',
    '',
    '',
    '',
    `Handed over from Bakers (${verifierLabel || 'Supervisor'})`,
    JSON.stringify(pkgItems),
  ]);
  return 1;
}

function createFgIncomingFromPackaging_(pkg, qaqcApproverLabel) {
  const sheet = getFgReceivesSheet_();
  const lr = sheet.getLastRow();
  const existingKeys = {};
  if (lr > 1) {
    sheet.getRange(2, 4, lr - 1, 5).getValues().forEach(r => {
      // pkgId|productId|grade
      existingKeys[String(r[0]) + '|' + String(r[2]) + '|' + String(r[4])] = true;
    });
  }
  const dateCompact = String(pkg.businessDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  const nowIso = new Date().toISOString();
  let created = 0;

  (pkg.items || []).forEach(it => {
    // 1. Perfect Baked Bread (Grade A) -> Finished Goods Store
    const pQty = Math.max(0, parseInt(it.perfectQty, 10) || 0);
    if (pQty > 0) {
      const k = pkg.pkgId + '|' + it.id + '|Perfect';
      if (!existingKeys[k]) {
        const recId = 'FGR-' + dateCompact + '-' + Math.floor(100 + Math.random() * 900);
        const unitPrice = Number(it.price || 0);
        sheet.appendRow([
          recId, nowIso, pkg.businessDate, pkg.pkgId, pkg.bakingBatchId,
          it.id, it.name, 'Perfect', it.unit || 'loaf',
          pQty, '', 0, unitPrice, pQty * unitPrice,
          qaqcApproverLabel, 'Pending Receipt', '', '',
          `Wrapped Grade A (${pkg.packagingLine || 'Packaging'})`
        ]);
        existingKeys[k] = true;
        created++;
      }
    }

    // 2. Non-Perfect Sellable Bread (Grade B) -> Finished Goods Store
    const npQty = Math.max(0, parseInt(it.nonPerfectQty, 10) || 0);
    if (npQty > 0) {
      const k = pkg.pkgId + '|' + it.id + '|Non-Perfect Sellable';
      if (!existingKeys[k]) {
        const recId = 'FGR-' + dateCompact + '-' + Math.floor(100 + Math.random() * 900);
        const unitPrice = Number(it.nonPerfectPrice !== undefined ? it.nonPerfectPrice : Math.round(Number(it.price || 0) * 0.8));
        sheet.appendRow([
          recId, nowIso, pkg.businessDate, pkg.pkgId, pkg.bakingBatchId,
          it.id, it.name, 'Non-Perfect Sellable', it.unit || 'loaf',
          npQty, '', 0, unitPrice, npQty * unitPrice,
          qaqcApproverLabel, 'Pending Receipt', '', '',
          `Wrapped Grade B Sellable (${pkg.packagingLine || 'Packaging'})`
        ]);
        existingKeys[k] = true;
        created++;
      }
    }
    // Note: Damaged Bread (Grade C) is intentionally NOT sent to Finished Goods Store!
  });
  return created;
}

function creditFgStock_(productId, productName, grade, unit, qtyToAdd, unitPrice) {
  const sheet = getFgStockSheet_();
  const lr = sheet.getLastRow();
  const nowIso = new Date().toISOString();
  const stockKey = `${productId}|${grade}`;

  if (lr > 1) {
    const rows = sheet.getRange(2, 1, lr - 1, FG_STOCK_HEADERS.length).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === stockKey) {
        const cur = rowToFgStock_(rows[i]);
        const nextRec = cur.totalReceived + Number(qtyToAdd);
        const nextStock = cur.currentStock + Number(qtyToAdd);
        const effPrice = Number(unitPrice) > 0 ? Number(unitPrice) : cur.unitPrice;
        const nextVal = Math.round(nextStock * effPrice);
        sheet.getRange(i + 2, 6, 1, 7).setValues([[effPrice, nextRec, cur.totalIssued, nextStock, nextVal, nowIso, nowIso]]);
        return nextStock;
      }
    }
  }
  const initStock = Number(qtyToAdd);
  const initPrice = Number(unitPrice || 0);
  sheet.appendRow([
    stockKey, productId, productName, grade, unit || 'loaf', initPrice,
    initStock, 0, initStock, Math.round(initStock * initPrice), nowIso, nowIso
  ]);
  return initStock;
}

function createSalesIncomingFromFg_(fgIssue, fgApproverLabel) {
  const sheet = getSalesReceivesSheet_();
  const lr = sheet.getLastRow();
  const existingKeys = {};
  if (lr > 1) {
    sheet.getRange(2, 4, lr - 1, 4).getValues().forEach(r => {
      existingKeys[String(r[0]) + '|' + String(r[1]) + '|' + String(r[3])] = true;
    });
  }
  const dateCompact = String(fgIssue.businessDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  const nowIso = new Date().toISOString();
  let added = 0;

  (fgIssue.items || []).forEach(it => {
    const qty = Math.max(0, Number(it.qty || 0));
    if (qty <= 0) return;
    const key = fgIssue.issueId + '|' + it.productId + '|' + it.grade;
    if (existingKeys[key]) return;
    const recId = 'SLR-' + dateCompact + '-' + Math.floor(100 + Math.random() * 900);
    const price = Number(it.unitPrice || 0);
    sheet.appendRow([
      recId, nowIso, fgIssue.businessDate, fgIssue.issueId,
      it.productId, it.productName, it.grade, it.unit || 'loaf',
      qty, '', 0, price, Math.round(qty * price),
      fgApproverLabel, 'Pending Receipt', '', '',
      [fgIssue.destinationSalesUnit, fgIssue.receivingSalesOfficer, fgIssue.notes].filter(Boolean).join(' • ')
    ]);
    existingKeys[key] = true;
    added++;
  });
  return added;
}

function creditSalesStock_(productId, productName, grade, unit, qtyToAdd, unitPrice) {
  const sheet = getSalesStockSheet_();
  const lr = sheet.getLastRow();
  const nowIso = new Date().toISOString();
  const stockKey = `${productId}|${grade}`;

  if (lr > 1) {
    const rows = sheet.getRange(2, 1, lr - 1, SALES_STOCK_HEADERS.length).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === stockKey) {
        const cur = rowToSalesStock_(rows[i]);
        const nextRec = cur.totalReceived + Number(qtyToAdd);
        const nextStock = cur.currentStock + Number(qtyToAdd);
        const effPrice = Number(unitPrice) > 0 ? Number(unitPrice) : cur.unitPrice;
        const nextVal = Math.round(nextStock * effPrice);
        sheet.getRange(i + 2, 6, 1, 6).setValues([[effPrice, nextRec, cur.totalReleased, nextStock, nextVal, nowIso]]);
        return nextStock;
      }
    }
  }
  const initStock = Number(qtyToAdd);
  const initPrice = Number(unitPrice || 0);
  sheet.appendRow([
    stockKey, productId, productName, grade, unit || 'loaf', initPrice,
    initStock, 0, initStock, Math.round(initStock * initPrice), nowIso
  ]);
  return initStock;
}

function rowToExpense_(row) {
  return {
    expenseId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    expenseDate: String(row[2] || ''),
    accountCode: String(row[3] || '6090'),
    accountName: String(row[4] || ''),
    department: String(row[5] || ''),
    vendor: String(row[6] || ''),
    description: String(row[7] || ''),
    amount: Number(row[8] || 0),
    paymentMethod: String(row[9] || 'Bank Transfer'),
    paymentAccountCode: String(row[10] || '1020'),
    paymentRef: String(row[11] || ''),
    voucherUrl: String(row[12] || ''),
    status: String(row[13] || 'Pending Approval'),
    submittedBy: String(row[14] || ''),
    submittedRole: String(row[15] || ''),
    l1ApprovedBy: String(row[16] || ''),
    l1ApprovedAt: String(row[17] || ''),
    paidBy: String(row[18] || ''),
    paidAt: String(row[19] || ''),
    glEntryId: String(row[20] || ''),
    notes: String(row[21] || ''),
  };
}

function rowToCoa_(row) {
  return {
    code: String(row[0] || '').trim(),
    name: String(row[1] || '').trim(),
    type: String(row[2] || 'Expense').trim(), // Asset | Liability | Equity | Income | COGS | Expense
    subCategory: String(row[3] || '').trim(),
    normalBalance: String(row[4] || 'Debit').trim(), // Debit | Credit
    openingBalance: Number(row[5] || 0),
    active: String(row[6]).toUpperCase() !== 'FALSE',
    notes: String(row[7] || ''),
  };
}

function rowToGlJournal_(row) {
  let lines = [];
  try { lines = row[12] ? JSON.parse(row[12]) : []; } catch (e) { lines = []; }
  return {
    entryId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    entryDate: String(row[2] || ''),
    sourceModule: String(row[3] || 'Manual'),
    sourceRefId: String(row[4] || ''),
    description: String(row[5] || ''),
    totalDebit: Number(row[6] || 0),
    totalCredit: Number(row[7] || 0),
    status: String(row[8] || 'Posted'),
    postedBy: String(row[9] || ''),
    postedRole: String(row[10] || ''),
    notes: String(row[11] || ''),
    lines: lines,
  };
}

function rowToControlFlag_(row) {
  return {
    flagId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    department: String(row[2] || 'General Operations'),
    severity: String(row[3] || 'High'),
    category: String(row[4] || 'Internal Control'),
    refId: String(row[5] || ''),
    title: String(row[6] || ''),
    details: String(row[7] || ''),
    assignedRole: String(row[8] || 'Dispatch'),
    status: String(row[9] || 'Open'),
    raisedBy: String(row[10] || ''),
    raisedRole: String(row[11] || ''),
    resolutionNotes: String(row[12] || ''),
    resolvedBy: String(row[13] || ''),
    resolvedAt: String(row[14] || ''),
  };
}

function rowToTicket_(row) {
  let activity = [];
  try { activity = row[29] ? JSON.parse(row[29]) : []; } catch (e) { activity = []; }
  return {
    ticketId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    channel: String(row[2] || 'Web Portal'),
    category: String(row[3] || 'General Inquiry / Feedback'),
    priority: String(row[4] || 'Medium'),
    slaDueAt: String(row[5] || ''),
    customerName: String(row[6] || ''),
    phone: String(row[7] || ''),
    email: String(row[8] || ''),
    customerCode: String(row[9] || ''),
    orderRef: String(row[10] || ''),
    subject: String(row[11] || ''),
    description: String(row[12] || ''),
    evidenceUrl: String(row[13] || ''),
    assignedRole: String(row[14] || 'CustomerService'),
    assignedStaffId: String(row[15] || ''),
    assignedStaffName: String(row[16] || ''),
    status: String(row[17] || 'New'),
    loggedBy: String(row[18] || ''),
    loggedRole: String(row[19] || ''),
    resolutionType: String(row[20] || ''),
    rootCause: String(row[21] || ''),
    compensationAmt: Number(row[22] || 0),
    resolutionNotes: String(row[23] || ''),
    resolvedBy: String(row[24] || ''),
    resolvedAt: String(row[25] || ''),
    lastNotifiedAt: String(row[26] || ''),
    lastNotifiedVia: String(row[27] || ''),
    csatRating: row[28] === '' || row[28] === undefined ? '' : Number(row[28]),
    activity: activity,
  };
}

function computeSlaDueIso_(priority, baseDateMs) {
  const hrs = TICKET_SLA_HOURS[priority] || 24;
  return new Date((baseDateMs || Date.now()) + hrs * 3600000).toISOString();
}

function createUnifiedTicketRow_(opts) {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const dateCompact = nowIso.slice(0, 10).replace(/-/g, '');
  const ticketId = 'CS-' + dateCompact + '-' + Math.floor(100 + Math.random() * 900);
  const channel = String(opts.channel || 'Web Portal').trim();
  const category = String(opts.category || 'General Inquiry / Feedback').trim();
  const priority = ['Critical', 'High', 'Medium', 'Low'].indexOf(String(opts.priority || '')) > -1
    ? String(opts.priority)
    : (category === 'Product Quality / Spoilage' || category === 'Payment / Billing / Refund' ? 'High' : 'Medium');
  const slaDueAt = computeSlaDueIso_(priority, nowMs);

  const defaultRole = TICKET_CATEGORY_DEFAULT_ROLE[category] || 'CustomerService';
  const assignedRole = String(opts.assignedRole || defaultRole).trim() || 'CustomerService';
  let assignedStaffId = String(opts.assignedStaffId || '').trim();
  let assignedStaffName = String(opts.assignedStaffName || '').trim();

  // Resolve staff name if ID provided
  if (assignedStaffId && !assignedStaffName) {
    const stSheet = getStaffSheet_();
    const stLr = stSheet.getLastRow();
    if (stLr > 1) {
      const sRows = stSheet.getRange(2, 1, stLr - 1, 4).getValues();
      for (let i = 0; i < sRows.length; i++) {
        if (String(sRows[i][0]) === assignedStaffId) {
          assignedStaffName = String(sRows[i][1] || '');
          break;
        }
      }
    }
  }

  const evidenceUrl = opts.evidenceBase64
    ? saveSupportEvidenceToDrive_(opts.evidenceBase64, opts.evidenceMimeType, opts.evidenceName, ticketId)
    : String(opts.evidenceUrl || '').trim();

  const initialStatus = assignedStaffId ? 'Assigned' : 'New';
  const loggedBy = String(opts.loggedBy || opts.customerName || 'Customer').trim();
  const loggedRole = String(opts.loggedRole || 'Customer').trim();
  const initialActivity = [{
    at: nowIso,
    actor: loggedBy,
    role: loggedRole,
    type: 'CREATED',
    note: `Complaint logged via ${channel} (${category} / ${priority})${assignedStaffName ? ' → Assigned to ' + assignedStaffName + ' (' + assignedRole + ')' : ' → Routed to ' + assignedRole + ' Unit'}.`,
  }];

  getTicketsSheet_().appendRow([
    ticketId,
    nowIso,
    channel,
    category,
    priority,
    slaDueAt,
    String(opts.customerName || '').trim(),
    String(opts.phone || '').trim(),
    String(opts.email || '').trim(),
    String(opts.customerCode || '').trim(),
    String(opts.orderRef || '').trim(),
    String(opts.subject || '').trim() || `${category} — ${opts.customerName || 'Customer'}`,
    String(opts.description || '').trim(),
    evidenceUrl,
    assignedRole,
    assignedStaffId,
    assignedStaffName,
    initialStatus,
    loggedBy,
    loggedRole,
    '',
    '',
    0,
    '',
    '',
    '',
    '',
    '',
    '',
    JSON.stringify(initialActivity),
  ]);

  logAudit_(loggedBy, loggedRole, 'TICKET_CREATED', `${ticketId} [${channel} / ${priority}] ${category} -> ${assignedStaffName || assignedRole}`);
  return { ticketId, slaDueAt, status: initialStatus, assignedRole, assignedStaffName, evidenceUrl };
}

function sendTicketUpdateEmail_(ticket, customMessage) {
  try {
    if (!ticket.email) return false;
    const settings = readSettingsMap_();
    const biz = settings.businessName || 'Finger Chops Ventures';
    const subject = `${biz} Customer Service — Ticket ${ticket.ticketId} (${ticket.status})`;
    const body = customMessage || (
      `Hello ${ticket.customerName},

` +
      `Update on your ${biz} Customer Service Ticket ${ticket.ticketId}:
` +
      `• Subject: ${ticket.subject}
` +
      `• Status: ${ticket.status}
` +
      (ticket.resolutionNotes ? `• Resolution: ${ticket.resolutionNotes}
` : '') +
      `
Thank you for your business with ${biz}.`
    );
    MailApp.sendEmail(ticket.email, subject, body);
    return true;
  } catch (e) {
    return false;
  }
}

function readCoaMap_() {
  const sheet = getCoaSheet_();
  const lr = sheet.getLastRow();
  const map = {};
  if (lr > 1) {
    sheet.getRange(2, 1, lr - 1, COA_HEADERS.length).getValues().forEach(r => {
      const a = rowToCoa_(r);
      if (a.code) map[a.code] = a;
    });
  }
  return map;
}

function getExistingGlSourceKeys_() {
  const sheet = getGlJournalSheet_();
  const lr = sheet.getLastRow();
  const map = {};
  if (lr > 1) {
    sheet.getRange(2, 4, lr - 1, 6).getValues().forEach(r => {
      const srcMod = String(r[0] || '').trim();
      const srcRef = String(r[1] || '').trim();
      const st = String(r[5] || '').trim();
      if (srcMod && srcRef && st !== 'Reversed') {
        map[srcMod + '|' + srcRef] = true;
      }
    });
  }
  return map;
}

function paymentMethodToCashAccount_(method) {
  const m = String(method || '').toLowerCase();
  if (m.indexOf('petty') > -1) return '1030';
  if (m.indexOf('cash') > -1) return '1010';
  if (m.indexOf('credit') > -1) return '1110';
  return '1020';
}

function postGlJournalEntry_(opts) {
  const coaMap = opts.coaMap || readCoaMap_();
  const sourceModule = String(opts.sourceModule || 'Manual').trim();
  const sourceRefId = String(opts.sourceRefId || '').trim();

  // Idempotency guard for automated module postings
  if (sourceModule !== 'Manual' && sourceRefId) {
    const existing = opts.existingKeys || getExistingGlSourceKeys_();
    if (existing[sourceModule + '|' + sourceRefId]) {
      return { skipped: true, entryId: '' };
    }
  }

  const rawLines = Array.isArray(opts.lines) ? opts.lines : [];
  const cleanedLines = [];
  let totalDr = 0;
  let totalCr = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const ln = rawLines[i];
    const code = String(ln.accountCode || '').trim();
    const dr = Math.round(Math.max(0, Number(ln.debit || 0)) * 100) / 100;
    const cr = Math.round(Math.max(0, Number(ln.credit || 0)) * 100) / 100;
    if (dr <= 0 && cr <= 0) continue;
    if (dr > 0 && cr > 0) throw new Error(`Account ${code} cannot have both Debit and Credit on the same line.`);
    const acct = coaMap[code];
    if (!acct) throw new Error(`Account code "${code}" does not exist in Chart of Accounts.`);
    totalDr = Math.round((totalDr + dr) * 100) / 100;
    totalCr = Math.round((totalCr + cr) * 100) / 100;
    cleanedLines.push({
      accountCode: acct.code,
      accountName: acct.name,
      accountType: acct.type,
      debit: dr,
      credit: cr,
      memo: String(ln.memo || '').trim(),
    });
  }

  if (cleanedLines.length < 2) throw new Error('A double-entry journal requires at least two non-zero lines.');
  if (totalDr <= 0) throw new Error('Total journal debit must be greater than zero.');
  if (Math.abs(totalDr - totalCr) > 0.01) {
    throw new Error(`Unbalanced journal entry: Total Debits (NGN ${totalDr}) do not equal Total Credits (NGN ${totalCr}).`);
  }

  const entryDate = String(opts.entryDate || new Date().toISOString().slice(0, 10)).trim().slice(0, 10);
  const entryId = String(opts.entryId || ('JE-' + entryDate.replace(/-/g, '') + '-' + Math.floor(1000 + Math.random() * 9000)));
  const rowArr = [
    entryId,
    new Date().toISOString(),
    entryDate,
    sourceModule,
    sourceRefId,
    String(opts.description || '').trim() || `${sourceModule} ${sourceRefId}`,
    totalDr,
    totalCr,
    'Posted',
    String(opts.postedBy || 'System').trim(),
    String(opts.postedRole || 'Accounts').trim(),
    String(opts.notes || '').trim(),
    JSON.stringify(cleanedLines),
  ];
  getGlJournalSheet_().appendRow(rowArr);
  if (opts.existingKeys && sourceModule !== 'Manual' && sourceRefId) {
    opts.existingKeys[sourceModule + '|' + sourceRefId] = true;
  }
  return { skipped: false, entryId, totalDebit: totalDr, totalCredit: totalCr };
}

function safeAutoPostGl_(opts) {
  try {
    return postGlJournalEntry_(opts);
  } catch (e) {
    Logger.log('Auto-GL post skipped: ' + e.message);
    return { skipped: true, error: e.message };
  }
}

function syncOperationalModulesToGl_(actorName, actorRole) {
  const coaMap = readCoaMap_();
  const existingKeys = getExistingGlSourceKeys_();
  let posted = 0;
  let skipped = 0;

  const tryPost = (cfg) => {
    const res = safeAutoPostGl_({ ...cfg, coaMap, existingKeys, postedBy: actorName || 'Auto-Sync', postedRole: actorRole || 'Accounts' });
    if (res && !res.skipped && res.entryId) posted++;
    else skipped++;
    return res;
  };

  // 1. Paid Expenses -> Dr Expense Account / Cr Payment Account
  const expSheet = getExpensesSheet_();
  const expLr = expSheet.getLastRow();
  if (expLr > 1) {
    expSheet.getRange(2, 1, expLr - 1, EXPENSE_HEADERS.length).getValues().forEach((r, idx) => {
      const ex = rowToExpense_(r);
      if (ex.status === 'Paid & Posted' && ex.amount > 0) {
        const payAcct = coaMap[ex.paymentAccountCode] ? ex.paymentAccountCode : paymentMethodToCashAccount_(ex.paymentMethod);
        const expAcct = coaMap[ex.accountCode] ? ex.accountCode : '6090';
        const res = tryPost({
          entryDate: ex.expenseDate,
          sourceModule: 'Expenses',
          sourceRefId: ex.expenseId,
          description: `Expense: ${ex.vendor} — ${ex.description}`,
          lines: [
            { accountCode: expAcct, debit: ex.amount, credit: 0, memo: ex.department },
            { accountCode: payAcct, debit: 0, credit: ex.amount, memo: `${ex.paymentMethod} ${ex.paymentRef}`.trim() },
          ],
        });
        if (res && res.entryId && !ex.glEntryId) {
          expSheet.getRange(idx + 2, 21).setValue(res.entryId);
        }
      }
    });
  }

  // 2. Online Wholesale Orders -> Bank Transfer (Dr 1020 / Cr 4010) OR Approved Credit Purchase (Dr 1110 AR / Cr 4010)
  // Skip non-credit orders that are posted directly via Cashier_Payments (prevents double-counting)
  const cashierPaidMap = getCashierPaidSummaryByOrder_();
  const oSheet = getOrdersSheet_();
  const oLr = oSheet.getLastRow();
  const orderTypeMap = {};
  if (oLr > 1) {
    oSheet.getRange(2, 1, oLr - 1, ORDER_HEADERS.length).getValues().forEach(r => {
      const o = rowToOrder_(r);
      orderTypeMap[o.orderId] = o;
      if (o.status !== 'Pending Verification' && o.status !== 'Credit Rejected' && o.creditApprovalStatus !== 'Credit Rejected' && o.totalAmount > 0) {
        const isCreditOrder = o.paymentType === 'Credit Purchase';
        if (isCreditOrder && o.creditApprovalStatus !== 'Credit Approved') return;
        if (!isCreditOrder && cashierPaidMap[o.orderId] && cashierPaidMap[o.orderId].totalPaid > 0) return;
        const cashAcct = isCreditOrder ? '1110' : paymentMethodToCashAccount_(o.paymentType);
        tryPost({
          entryDate: (o.pickupDate || o.createdAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
          sourceModule: isCreditOrder ? 'Credit_Orders' : 'Orders',
          sourceRefId: o.orderId,
          description: `${isCreditOrder ? 'Credit Purchase Order' : 'Online Wholesale Order'} — ${o.customerName} (${o.totalUnits} loaves)`,
          lines: [
            { accountCode: cashAcct, debit: o.totalAmount, credit: 0, memo: isCreditOrder ? `Due ${o.creditDueDate || ''}` : (o.paymentRef || 'Verified payment') },
            { accountCode: '4010', debit: 0, credit: o.totalAmount, memo: o.orderId },
          ],
        });
      }
    });
  }

  // 2A. Cashier Counter Payments (Cash / POS / Transfer / Cheque / Split) -> Dr Cash/Bank legs / Cr 4010 Sales (or 1110 AR for Credit orders)
  const cshSheet = getCashierPaymentsSheet_();
  const cshLr = cshSheet.getLastRow();
  if (cshLr > 1) {
    cshSheet.getRange(2, 1, cshLr - 1, CASHIER_PAYMENT_HEADERS.length).getValues().forEach((r, idx) => {
      const p = rowToCashierPayment_(r);
      if (p.status !== 'Posted' || !(p.amountPaidNow > 0)) return;
      const linkedOrd = orderTypeMap[p.orderId];
      const isCreditOrder = linkedOrd && linkedOrd.paymentType === 'Credit Purchase';
      const legs = Array.isArray(p.splitLegs) && p.splitLegs.length > 0
        ? p.splitLegs
        : [{ method: p.paymentSummary || 'Cash', amount: p.amountPaidNow, ref: p.paymentRef }];
      const lines = [];
      legs.forEach(lg => {
        const amt = Math.round(Number(lg.amount || 0) * 100) / 100;
        if (amt > 0) {
          lines.push({
            accountCode: lg.accountCode || paymentMethodToCashAccount_(lg.method),
            debit: amt,
            credit: 0,
            memo: `${lg.method}${lg.ref ? ' ' + lg.ref : ''}`.trim(),
          });
        }
      });
      if (lines.length === 0) return;
      lines.push({
        accountCode: isCreditOrder ? '1110' : '4010',
        debit: 0,
        credit: p.amountPaidNow,
        memo: `${p.orderId} (${p.receiptId})`,
      });
      const res = tryPost({
        entryDate: p.paymentDate || (p.createdAt || '').slice(0, 10),
        sourceModule: 'Cashier_Payment',
        sourceRefId: p.receiptId,
        description: `Cashier Counter Payment (${p.orderId}) — ${p.customerName}`,
        lines,
      });
      if (res && res.entryId && !p.glEntryId) {
        cshSheet.getRange(idx + 2, 19).setValue(res.entryId);
      }
    });
  }

  // 2B. Customer Credit Repayments -> Dr Cash/Bank / Cr Accounts Receivable 1110
  const cpSheet = getCreditPaymentsSheet_();
  const cpLr = cpSheet.getLastRow();
  if (cpLr > 1) {
    cpSheet.getRange(2, 1, cpLr - 1, CREDIT_PAYMENT_HEADERS.length).getValues().forEach((r, idx) => {
      const cp = rowToCreditPayment_(r);
      if (cp.amountPaid > 0) {
        const cashAcct = paymentMethodToCashAccount_(cp.paymentMethod);
        const res = tryPost({
          entryDate: cp.paymentDate || (cp.createdAt || '').slice(0, 10),
          sourceModule: 'Customer_Credit_Payment',
          sourceRefId: cp.paymentId,
          description: `Credit Repayment (${cp.orderId}) — ${cp.customerName}`,
          lines: [
            { accountCode: cashAcct, debit: cp.amountPaid, credit: 0, memo: `${cp.paymentMethod} ${cp.paymentRef}`.trim() },
            { accountCode: '1110', debit: 0, credit: cp.amountPaid, memo: `${cp.customerCode} / ${cp.orderId}` },
          ],
        });
        if (res && res.entryId && !cp.glEntryId) {
          cpSheet.getRange(idx + 2, 13).setValue(res.entryId);
        }
      }
    });
  }

  // 3. Sales Unit Cashier-Confirmed Releases -> Dr Cash/Bank/AR / Cr Sales Revenue (Perfect vs Non-Perfect)
  const srSheet = getSalesReleasesSheet_();
  const srLr = srSheet.getLastRow();
  if (srLr > 1) {
    srSheet.getRange(2, 1, srLr - 1, SALES_RELEASE_HEADERS.length).getValues().forEach(r => {
      const rel = rowToSalesRelease_(r);
      if ((rel.releaseStatus === 'Payment Confirmed — Ready to Release' || rel.releaseStatus === 'Released') && rel.totalAmount > 0) {
        const cashAcct = paymentMethodToCashAccount_(rel.paymentMethod);
        const amtConf = rel.paymentMethod === 'Approved Marketer Credit' ? 0 : Math.min(rel.totalAmount, rel.amountConfirmed || rel.totalAmount);
        const arBal = Math.max(0, rel.totalAmount - amtConf);
        let perfAmt = 0, nonPerfAmt = 0;
        (rel.items || []).forEach(it => {
          if (it.grade === 'Non-Perfect Sellable') nonPerfAmt += Number(it.lineAmount || 0);
          else perfAmt += Number(it.lineAmount || 0);
        });
        if (perfAmt + nonPerfAmt <= 0) perfAmt = rel.totalAmount;
        const lines = [];
        if (amtConf > 0) lines.push({ accountCode: cashAcct, debit: amtConf, credit: 0, memo: `${rel.paymentMethod} ${rel.paymentRef}`.trim() });
        if (arBal > 0) lines.push({ accountCode: '1110', debit: arBal, credit: 0, memo: `${rel.recipientType}: ${rel.recipientName}` });
        const mainRevAcct = rel.recipientType === 'Marketer' ? '4030' : '4020';
        if (perfAmt > 0) lines.push({ accountCode: mainRevAcct, debit: 0, credit: perfAmt, memo: `${rel.recipientName}` });
        if (nonPerfAmt > 0) lines.push({ accountCode: '4040', debit: 0, credit: nonPerfAmt, memo: 'Grade B Sellable' });
        tryPost({
          entryDate: rel.businessDate,
          sourceModule: 'Sales_Unit',
          sourceRefId: rel.releaseId,
          description: `Sales Unit Release (${rel.recipientType}: ${rel.recipientName})`,
          lines,
        });
      }
    });
  }

  // 4. Settled Marketer Sales -> Dr Bank 1020 (+ Dr AR 1110 if unpaid balance) / Cr Field Marketer Sales 4030
  const mkSheet = getMarketerSalesSheet_();
  const mkLr = mkSheet.getLastRow();
  if (mkLr > 1) {
    mkSheet.getRange(2, 1, mkLr - 1, MARKETER_SALES_HEADERS.length).getValues().forEach(r => {
      const m = rowToMarketerSale_(r);
      if (m.returnApprovalStatus === 'Settled' && m.expectedSalesValue > 0) {
        const remitted = Math.min(m.expectedSalesValue, Math.max(0, m.amountRemitted));
        const bal = Math.max(0, m.expectedSalesValue - remitted);
        const lines = [];
        if (remitted > 0) lines.push({ accountCode: '1020', debit: remitted, credit: 0, memo: `Remittance by ${m.marketerName}` });
        if (bal > 0) lines.push({ accountCode: '1110', debit: bal, credit: 0, memo: `Unpaid marketer balance (${m.marketerName})` });
        lines.push({ accountCode: '4030', debit: 0, credit: m.expectedSalesValue, memo: `${m.totalSold} loaves sold` });
        tryPost({
          entryDate: m.businessDate,
          sourceModule: 'Marketer_Sales',
          sourceRefId: m.recordId,
          description: `Marketer Sales Settlement — ${m.marketerName} (${m.salesPoint})`,
          lines,
        });
      }
    });
  }

  // 5. Store Inventory Approved GRNs & Production Issues
  const invSheet = getInventoryTxnsSheet_();
  const invLr = invSheet.getLastRow();
  if (invLr > 1) {
    invSheet.getRange(2, 1, invLr - 1, INVENTORY_TXN_HEADERS.length).getValues().forEach(r => {
      const t = rowToInventoryTxn_(r);
      if (t.approvalStatus !== 'Approved' || !(t.totalValue > 0)) return;
      if (t.txnType === 'Receive (GRN)') {
        tryPost({
          entryDate: t.businessDate,
          sourceModule: 'Store_GRN',
          sourceRefId: t.txnId,
          description: `Raw Material GRN: ${t.materialName} x${t.quantity} ${t.unit} (${t.counterparty})`,
          lines: [
            { accountCode: '1210', debit: t.totalValue, credit: 0, memo: t.materialName },
            { accountCode: '2010', debit: 0, credit: t.totalValue, memo: t.counterparty || 'Supplier' },
          ],
        });
      } else if (t.txnType === 'Issue to Production' || t.txnType === 'Issue to Pre-Mix Unit' || t.txnType === 'Issue to Mixing Unit') {
        const isPkg = t.materialName.toLowerCase().indexOf('nylon') > -1 || t.materialName.toLowerCase().indexOf('packag') > -1;
        tryPost({
          entryDate: t.businessDate,
          sourceModule: 'Store_Issue',
          sourceRefId: t.txnId,
          description: `Material Issued (${t.txnType}): ${t.materialName} x${t.quantity} ${t.unit}`,
          lines: [
            { accountCode: isPkg ? '5020' : '5010', debit: t.totalValue, credit: 0, memo: t.txnType },
            { accountCode: '1210', debit: 0, credit: t.totalValue, memo: t.materialName },
          ],
        });
      }
    });
  }

  // 6. HR Staff Loans Disbursed -> Dr Staff Loans Receivable 1120 / Cr Bank 1020
  const lnSheet = getHrLoansSheet_();
  const lnLr = lnSheet.getLastRow();
  if (lnLr > 1) {
    lnSheet.getRange(2, 1, lnLr - 1, HR_LOAN_HEADERS.length).getValues().forEach(r => {
      const ln = rowToHrLoan_(r);
      if ((ln.approvalStatus === 'Approved & Disbursed' || ln.approvalStatus === 'Paid Off') && ln.principal > 0) {
        tryPost({
          entryDate: (ln.disbursedAt || ln.createdAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
          sourceModule: 'HR_Loan',
          sourceRefId: ln.loanId,
          description: `Staff Loan Disbursed — ${ln.employeeName} (${ln.loanType})`,
          lines: [
            { accountCode: '1120', debit: ln.principal, credit: 0, memo: ln.employeeName },
            { accountCode: '1020', debit: 0, credit: ln.principal, memo: ln.loanId },
          ],
        });
      }
    });
  }

  // 7. HR Paid Payroll -> Dr Salaries 6010 / Cr Bank 1020, Staff Loans 1120, PAYE/Pension 2030
  const paySheet = getHrPayrollSheet_();
  const payLr = paySheet.getLastRow();
  if (payLr > 1) {
    paySheet.getRange(2, 1, payLr - 1, HR_PAYROLL_HEADERS.length).getValues().forEach(r => {
      const p = rowToHrPayroll_(r);
      if (p.payrollStatus === 'Paid & Posted' && p.grossPay > 0) {
        const netSalaryCost = Math.max(0, p.grossPay - p.attendanceDeduction - p.otherDeductions);
        const taxPen = Math.max(0, p.taxPaye + p.pensionDeduction);
        const loanDed = Math.max(0, p.loanDeduction);
        const netPaid = Math.max(0, netSalaryCost - taxPen - loanDed);
        if (netSalaryCost <= 0) return;
        const lines = [{ accountCode: '6010', debit: netSalaryCost, credit: 0, memo: `Payroll ${p.payPeriod} — ${p.employeeName}` }];
        if (netPaid > 0) lines.push({ accountCode: '1020', debit: 0, credit: netPaid, memo: 'Net Salary Paid' });
        if (loanDed > 0) lines.push({ accountCode: '1120', debit: 0, credit: loanDed, memo: `Loan Recovery ${p.linkedLoanIds}` });
        if (taxPen > 0) lines.push({ accountCode: '2030', debit: 0, credit: taxPen, memo: 'PAYE & Pension Withheld' });
        tryPost({
          entryDate: (p.paidAt || p.createdAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
          sourceModule: 'HR_Payroll',
          sourceRefId: p.payrollId,
          description: `Payroll Paid (${p.payPeriod}) — ${p.employeeName}`,
          lines,
        });
      }
    });
  }

  // 8. Completed Maintenance Work Orders -> Dr 6040 Bakery Equipment Maintenance & Repairs / Cr Payment Account
  const mWoSheet = getMaintWorkOrdersSheet_();
  const mWoLr = mWoSheet.getLastRow();
  if (mWoLr > 1) {
    mWoSheet.getRange(2, 1, mWoLr - 1, MAINT_WO_HEADERS.length).getValues().forEach((r, idx) => {
      const wo = rowToMaintWorkOrder_(r);
      if ((wo.status === 'Completed' || wo.status === 'Closed') && wo.totalCost > 0) {
        const payAcct = paymentMethodToCashAccount_(wo.paymentMethod || 'Bank Transfer');
        const res = tryPost({
          entryDate: (wo.completedAt || wo.reportedDate || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
          sourceModule: 'Maintenance',
          sourceRefId: wo.workOrderId,
          description: `Equipment Repair (${wo.equipmentName}) — ${wo.issueType}`,
          lines: [
            { accountCode: '6040', debit: wo.totalCost, credit: 0, memo: `Labor ${wo.laborCost} + Parts ${wo.partsCost}` },
            { accountCode: payAcct, debit: 0, credit: wo.totalCost, memo: `${wo.assignedTech || 'Maintenance'} (${wo.paymentMethod})` },
          ],
        });
        if (res && res.entryId && !wo.glEntryId) {
          mWoSheet.getRange(idx + 2, 24).setValue(res.entryId);
        }
      }
    });
  }

  return { posted, skipped };
}

function parseChecklistJson_(raw, fallbackTemplate) {
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch (e) {}
  return fallbackTemplate.map(item => ({ key: item.key, label: item.label, done: false }));
}

function rowToHrEmployee_(row) {
  const basic = Number(row[11] || 0);
  const housing = Number(row[12] || 0);
  const transport = Number(row[13] || 0);
  const other = Number(row[14] || 0);
  return {
    employeeId: String(row[0] || ''),
    staffId: String(row[1] || ''),
    biometricId: String(row[2] || ''),
    fullName: String(row[3] || ''),
    department: String(row[4] || 'Production / Baking'),
    jobTitle: String(row[5] || ''),
    employmentType: String(row[6] || 'Full-Time'),
    phone: String(row[7] || ''),
    email: String(row[8] || ''),
    hireDate: String(row[9] || ''),
    workShift: String(row[10] || 'Morning Shift (07:00 - 15:00)'),
    basicSalary: basic,
    housingAllowance: housing,
    transportAllowance: transport,
    otherAllowances: other,
    monthlyGross: basic + housing + transport + other,
    bankName: String(row[15] || ''),
    accountNumber: String(row[16] || ''),
    accountName: String(row[17] || ''),
    guarantorInfo: String(row[18] || ''),
    annualLeaveDays: Number(row[19] || 15),
    status: String(row[20] || 'Onboarding'),
    onboardingChecklist: parseChecklistJson_(row[21], DEFAULT_ONBOARDING_CHECKLIST),
    offboardingChecklist: parseChecklistJson_(row[22], DEFAULT_OFFBOARDING_CHECKLIST),
    exitDate: String(row[23] || ''),
    exitReason: String(row[24] || ''),
    notes: String(row[25] || ''),
    createdAt: String(row[26] || ''),
    updatedAt: String(row[27] || ''),
    // Personal Biodata & Identification
    gender: String(row[28] || ''),
    dateOfBirth: String(row[29] || ''),
    maritalStatus: String(row[30] || ''),
    nationality: String(row[31] || 'Nigerian'),
    stateOfOrigin: String(row[32] || ''),
    lgaOfOrigin: String(row[33] || ''),
    residentialAddress: String(row[34] || ''),
    altPhone: String(row[35] || ''),
    nin: String(row[36] || ''),
    idType: String(row[37] || ''),
    idNumber: String(row[38] || ''),
    bloodGroup: String(row[39] || ''),
    genotype: String(row[40] || ''),
    qualification: String(row[41] || ''),
    taxPensionPin: String(row[42] || ''),
    // Next of Kin
    nokName: String(row[43] || ''),
    nokRelationship: String(row[44] || ''),
    nokPhone: String(row[45] || ''),
    nokEmail: String(row[46] || ''),
    nokAddress: String(row[47] || ''),
    // Guarantor 1
    g1Name: String(row[48] || ''),
    g1Relationship: String(row[49] || ''),
    g1Phone: String(row[50] || ''),
    g1Occupation: String(row[51] || ''),
    g1Address: String(row[52] || ''),
    g1IdInfo: String(row[53] || ''),
    // Guarantor 2
    g2Name: String(row[54] || ''),
    g2Relationship: String(row[55] || ''),
    g2Phone: String(row[56] || ''),
    g2AddressOccupation: String(row[57] || ''),
    photoUrl: String(row[58] || ''),
  };
}

function getHrPhotosSheet_() {
  const sh = getOrCreateSheet_(SHEETS.HR_PHOTOS, HR_PHOTO_HEADERS, []);
  ensureSheetColumns_(sh, HR_PHOTO_HEADERS);
  return sh;
}

function getOrCreateStaffPhotosFolder_() {
  const folders = DriveApp.getFoldersByName(STAFF_PHOTOS_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(STAFF_PHOTOS_FOLDER_NAME);
}

function saveStaffPhotoToDrive_(base64Data, mimeType, fileName, photoId) {
  if (!base64Data) return { viewUrl: '', thumbUrl: '' };
  const cleanBase64 = base64Data.indexOf(',') > -1 ? base64Data.split(',')[1] : base64Data;
  const decoded = Utilities.base64Decode(cleanBase64);
  const safeName = `${photoId}_${fileName || 'staff_photo.jpg'}`;
  const blob = Utilities.newBlob(decoded, mimeType || 'image/jpeg', safeName);
  const file = getOrCreateStaffPhotosFolder_().createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const fid = file.getId();
  return {
    viewUrl: file.getUrl(),
    thumbUrl: `https://drive.google.com/thumbnail?id=${fid}&sz=w800`,
  };
}

function rowToHrPhoto_(row) {
  return {
    photoId: String(row[0] || ''),
    timestamp: String(row[1] || ''),
    employeeId: String(row[2] || ''),
    staffId: String(row[3] || ''),
    fullName: String(row[4] || ''),
    department: String(row[5] || ''),
    jobTitle: String(row[6] || ''),
    photoType: String(row[7] || 'Staff ID / Passport Portrait'),
    driveUrl: String(row[8] || ''),
    thumbUrl: String(row[9] || ''),
    locationTag: String(row[10] || ''),
    capturedBy: String(row[11] || ''),
    capturedRole: String(row[12] || ''),
    notes: String(row[13] || ''),
  };
}

function rowToHrAttendance_(row) {
  return {
    logId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    attendanceDate: String(row[2] || ''),
    employeeId: String(row[3] || ''),
    employeeName: String(row[4] || ''),
    department: String(row[5] || ''),
    biometricId: String(row[6] || ''),
    workShift: String(row[7] || ''),
    clockIn: String(row[8] || ''),
    clockOut: String(row[9] || ''),
    hoursWorked: Number(row[10] || 0),
    lateMinutes: Number(row[11] || 0),
    overtimeHours: Number(row[12] || 0),
    status: String(row[13] || 'Present'),
    sourceDevice: String(row[14] || 'Biometric Machine'),
    notes: String(row[15] || ''),
  };
}

function rowToHrLeave_(row) {
  return {
    leaveId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    employeeId: String(row[2] || ''),
    employeeName: String(row[3] || ''),
    department: String(row[4] || ''),
    leaveType: String(row[5] || 'Annual Leave'),
    startDate: String(row[6] || ''),
    endDate: String(row[7] || ''),
    daysRequested: Number(row[8] || 1),
    paidType: String(row[9] || 'Paid'),
    reliefOfficer: String(row[10] || ''),
    reason: String(row[11] || ''),
    approvalStatus: String(row[12] || 'Pending Approval'),
    reviewedBy: String(row[13] || ''),
    reviewedAt: String(row[14] || ''),
    reviewNotes: String(row[15] || ''),
  };
}

function rowToHrLoan_(row) {
  let history = [];
  try { history = row[19] ? JSON.parse(row[19]) : []; } catch (e) { history = []; }
  return {
    loanId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    employeeId: String(row[2] || ''),
    employeeName: String(row[3] || ''),
    department: String(row[4] || ''),
    loanType: String(row[5] || 'Salary Advance'),
    principal: Number(row[6] || 0),
    interestRate: Number(row[7] || 0),
    totalPayable: Number(row[8] || 0),
    tenorMonths: Number(row[9] || 1),
    monthlyDeduction: Number(row[10] || 0),
    totalRepaid: Number(row[11] || 0),
    outstandingBalance: Number(row[12] || 0),
    startMonth: String(row[13] || ''),
    purpose: String(row[14] || ''),
    approvalStatus: String(row[15] || 'Pending L1 (HR)'),
    hrApprovedBy: String(row[16] || ''),
    accountsDisbursedBy: String(row[17] || ''),
    disbursedAt: String(row[18] || ''),
    repaymentHistory: history,
    notes: String(row[20] || ''),
  };
}

function rowToHrPayroll_(row) {
  return {
    payrollId: String(row[0] || ''),
    createdAt: String(row[1] || ''),
    payPeriod: String(row[2] || ''),
    employeeId: String(row[3] || ''),
    employeeName: String(row[4] || ''),
    department: String(row[5] || ''),
    jobTitle: String(row[6] || ''),
    bankDetails: String(row[7] || ''),
    basicSalary: Number(row[8] || 0),
    housingAllowance: Number(row[9] || 0),
    transportAllowance: Number(row[10] || 0),
    otherAllowances: Number(row[11] || 0),
    overtimeBonus: Number(row[12] || 0),
    grossPay: Number(row[13] || 0),
    absentUnpaidDays: Number(row[14] || 0),
    attendanceDeduction: Number(row[15] || 0),
    loanDeduction: Number(row[16] || 0),
    linkedLoanIds: String(row[17] || ''),
    taxPaye: Number(row[18] || 0),
    pensionDeduction: Number(row[19] || 0),
    otherDeductions: Number(row[20] || 0),
    totalDeductions: Number(row[21] || 0),
    netPay: Number(row[22] || 0),
    payrollStatus: String(row[23] || 'Draft'),
    approvedByHr: String(row[24] || ''),
    paidByAccounts: String(row[25] || ''),
    paidAt: String(row[26] || ''),
  };
}

function parseHHMMToMinutes_(hhmm) {
  const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function computeAttendanceMetrics_(workShift, clockIn, clockOut, explicitStatus, graceMins) {
  const shift = HR_SHIFT_TIMES[workShift] || HR_SHIFT_TIMES['Morning Shift (07:00 - 15:00)'];
  const grace = Number(graceMins !== undefined ? graceMins : 15);
  const inMin = parseHHMMToMinutes_(clockIn);
  const outMin = parseHHMMToMinutes_(clockOut);

  if (explicitStatus === 'Absent' || explicitStatus === 'On Leave') {
    return { hoursWorked: 0, lateMinutes: 0, overtimeHours: 0, status: explicitStatus };
  }

  let lateMinutes = 0;
  let hoursWorked = 0;
  let overtimeHours = 0;
  let status = explicitStatus || 'Present';

  if (inMin !== null) {
    // Handle late calculation relative to shift start
    let diff = inMin - shift.startMin;
    if (shift.startMin >= 20 * 60 && inMin < 6 * 60) diff = (inMin + 24 * 60) - shift.startMin;
    if (diff > grace) lateMinutes = diff;
  }

  if (inMin !== null && outMin !== null) {
    let workedMins = outMin - inMin;
    if (workedMins < 0) workedMins += 24 * 60; // Overnight shift
    hoursWorked = Math.round((workedMins / 60) * 100) / 100;
    if (hoursWorked > shift.standardHrs) {
      overtimeHours = Math.round((hoursWorked - shift.standardHrs) * 100) / 100;
    }
    if (!explicitStatus || explicitStatus === 'Auto') {
      if (hoursWorked < shift.standardHrs * 0.5) status = 'Half Day';
      else if (lateMinutes > 0) status = 'Late';
      else status = 'Present';
    }
  } else if (inMin !== null) {
    if (!explicitStatus || explicitStatus === 'Auto') {
      status = lateMinutes > 0 ? 'Late' : 'Present';
    }
  } else {
    status = explicitStatus && explicitStatus !== 'Auto' ? explicitStatus : 'Absent';
  }

  return { hoursWorked, lateMinutes, overtimeHours, status };
}

function applyLoanRepayment_(loanIdsStr, totalDeducted, referenceLabel, actorLabel) {
  let remainingToApply = Math.max(0, Number(totalDeducted || 0));
  if (remainingToApply <= 0) return;
  const targetIds = String(loanIdsStr || '').split(',').map(s => s.trim()).filter(Boolean);
  if (targetIds.length === 0) return;

  const sheet = getHrLoansSheet_();
  const lr = sheet.getLastRow();
  if (lr <= 1) return;
  const rows = sheet.getRange(2, 1, lr - 1, HR_LOAN_HEADERS.length).getValues();
  const nowIso = new Date().toISOString();

  targetIds.forEach(lid => {
    if (remainingToApply <= 0) return;
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === lid) {
        const ln = rowToHrLoan_(rows[i]);
        if (ln.approvalStatus !== 'Approved & Disbursed' || ln.outstandingBalance <= 0) break;
        const pay = Math.min(remainingToApply, ln.outstandingBalance);
        const nextRepaid = Math.round((ln.totalRepaid + pay) * 100) / 100;
        const nextBal = Math.max(0, Math.round((ln.outstandingBalance - pay) * 100) / 100);
        const nextStatus = nextBal <= 0 ? 'Paid Off' : 'Approved & Disbursed';
        const nextHistory = ln.repaymentHistory.concat([{
          date: nowIso,
          amount: pay,
          method: referenceLabel,
          recordedBy: actorLabel,
        }]);
        sheet.getRange(i + 2, 12, 1, 2).setValues([[nextRepaid, nextBal]]);
        sheet.getRange(i + 2, 16).setValue(nextStatus);
        sheet.getRange(i + 2, 20).setValue(JSON.stringify(nextHistory));
        remainingToApply -= pay;
        break;
      }
    }
  });
}

function countOverlapDaysInMonth_(startIso, endIso, payPeriod) {
  if (!startIso || !endIso || !payPeriod) return 0;
  const parts = String(payPeriod).split('-');
  if (parts.length !== 2) return 0;
  const yr = parseInt(parts[0], 10);
  const mo = parseInt(parts[1], 10) - 1;
  const monthStart = new Date(Date.UTC(yr, mo, 1));
  const monthEnd = new Date(Date.UTC(yr, mo + 1, 0));
  const sDate = new Date(startIso + 'T00:00:00Z');
  const eDate = new Date(endIso + 'T00:00:00Z');
  if (isNaN(sDate.getTime()) || isNaN(eDate.getTime())) return 0;
  const from = sDate > monthStart ? sDate : monthStart;
  const to = eDate < monthEnd ? eDate : monthEnd;
  if (to < from) return 0;
  return Math.floor((to.getTime() - from.getTime()) / 86400000) + 1;
}

function rowToStaffInternal_(row) {
  return {
    staffId: String(row[0] || ''),
    fullName: String(row[1] || ''),
    username: String(row[2] || ''),
    role: String(row[3] || 'Dispatch'),
    pinHash: String(row[4] || ''),
    status: String(row[5] || 'Active'),
    createdAt: String(row[6] || ''),
    lastLogin: String(row[7] || ''),
    email: String(row[8] || '').trim(),
    phone: String(row[9] || '').trim(),
    mfaEnabled: row[10] === '' || row[10] === undefined ? true : isTrue_(row[10]),
    mfaMethod: String(row[11] || 'Auto').trim() || 'Auto',
    totpSecret: String(row[12] || '').trim(),
    mustChangePassword: isTrue_(row[13]),
  };
}

function rowToStaffPublic_(row) {
  const st = rowToStaffInternal_(row);
  return {
    staffId: st.staffId,
    fullName: st.fullName,
    username: st.username,
    role: st.role,
    pinEncrypted: isHashedPin_(st.pinHash),
    status: st.status,
    createdAt: st.createdAt,
    lastLogin: st.lastLogin,
    email: st.email,
    phone: st.phone,
    mfaEnabled: st.mfaEnabled,
    mfaMethod: st.mfaMethod,
    totpEnrolled: Boolean(st.totpSecret),
    mustChangePassword: st.mustChangePassword,
  };
}

function rowToCustomerInternal_(row) {
  const creditLimit = Math.max(0, Number(row[13] || 0));
  const creditTermsDays = Math.max(1, parseInt(row[14], 10) || 7);
  const creditUsed = Math.max(0, Number(row[15] || 0));
  return {
    customerCode: String(row[0] || ''),
    customerName: String(row[1] || ''),
    phone: String(row[2] || '').trim(),
    email: String(row[3] || '').trim(),
    accessPinHash: String(row[4] || ''),
    status: String(row[5] || 'Approved'),
    defaultNotes: String(row[6] || ''),
    createdAt: String(row[7] || ''),
    mfaEnabled: row[8] === '' || row[8] === undefined ? true : isTrue_(row[8]),
    mfaMethod: String(row[9] || 'Auto').trim() || 'Auto',
    totpSecret: String(row[10] || '').trim(),
    mustChangePassword: isTrue_(row[11]),
    creditEnabled: isTrue_(row[12]),
    creditLimit: creditLimit,
    creditTermsDays: creditTermsDays,
    creditUsed: creditUsed,
    availableCredit: Math.max(0, creditLimit - creditUsed),
  };
}

function rowToCustomerPublic_(row) {
  const c = rowToCustomerInternal_(row);
  return {
    customerCode: c.customerCode,
    customerName: c.customerName,
    phone: c.phone,
    email: c.email,
    pinEncrypted: isHashedPin_(c.accessPinHash),
    status: c.status,
    defaultNotes: c.defaultNotes,
    createdAt: c.createdAt,
    mfaEnabled: c.mfaEnabled,
    mfaMethod: c.mfaMethod,
    totpEnrolled: Boolean(c.totpSecret),
    mustChangePassword: c.mustChangePassword,
    creditEnabled: c.creditEnabled,
    creditLimit: c.creditLimit,
    creditTermsDays: c.creditTermsDays,
    creditUsed: c.creditUsed,
    availableCredit: c.availableCredit,
  };
}

// ============================================================================
// MFA CHALLENGE & FIRST-LOGIN PASSWORD ENGINE
// ============================================================================

function sendOtpEmail_(email, code, displayName, businessName) {
  try {
    const biz = businessName || 'Finger Chops Ventures';
    const subject = `${biz} — Your Login Verification Code: ${code}`;
    const body =
      `Hello ${displayName},\n\n` +
      `Your 6-digit verification code for ${biz} is:\n\n` +
      `    ${code}\n\n` +
      `This code expires in 5 minutes. If you did not try to sign in, contact Administration immediately.`;
    MailApp.sendEmail(email, subject, body);
    return true;
  } catch (e) {
    return false;
  }
}

function hasTermiiConfigured_() {
  return Boolean(PropertiesService.getScriptProperties().getProperty('TERMII_API_KEY'));
}

function resolveMfaChannel_(methodPref, email, phone, totpSecret) {
  const pref = String(methodPref || 'Auto').trim();
  const canEmail = Boolean(email && email.indexOf('@') > -1);
  const canSms = Boolean(phone && hasTermiiConfigured_());

  if (pref === 'Authenticator App') return 'Authenticator App';
  if (pref === 'Email OTP' && canEmail) return 'Email OTP';
  if (pref === 'SMS OTP' && canSms) return 'SMS OTP';

  // Auto priority: Enrolled Authenticator App -> Email OTP -> Termii SMS OTP -> New Authenticator App enrollment
  if (totpSecret) return 'Authenticator App';
  if (canEmail) return 'Email OTP';
  if (canSms) return 'SMS OTP';
  return 'Authenticator App';
}

function createChallenge_(obj) {
  const token = Utilities.getUuid() + '-' + Utilities.getUuid();
  CacheService.getScriptCache().put('AUTH_CHAL_' + token, JSON.stringify(obj), CHALLENGE_TTL_SECONDS);
  return token;
}

function readChallenge_(token) {
  if (!token) return null;
  const raw = CacheService.getScriptCache().get('AUTH_CHAL_' + token);
  return raw ? JSON.parse(raw) : null;
}

function updateChallenge_(token, obj) {
  CacheService.getScriptCache().put('AUTH_CHAL_' + token, JSON.stringify(obj), CHALLENGE_TTL_SECONDS);
}

function deleteChallenge_(token) {
  if (token) CacheService.getScriptCache().remove('AUTH_CHAL_' + token);
}


// ============================================================================
// DEVICE REGISTRATION & OTP CONFIRMATION ENGINE
// ============================================================================

function getRegisteredDevicesSheet_() {
  const sh = getOrCreateSheet_(SHEETS.REGISTERED_DEVICES, REGISTERED_DEVICE_HEADERS, []);
  ensureSheetColumns_(sh, REGISTERED_DEVICE_HEADERS);
  return sh;
}

function rowToRegisteredDevice_(row) {
  return {
    deviceId: String(row[0] || '').trim(),
    accountType: String(row[1] || 'Staff').trim(),
    accountId: String(row[2] || '').trim(),
    accountName: String(row[3] || '').trim(),
    accountRole: String(row[4] || '').trim(),
    deviceName: String(row[5] || 'Unknown Device').trim(),
    browser: String(row[6] || '').trim(),
    os: String(row[7] || '').trim(),
    deviceType: String(row[8] || 'Desktop').trim(),
    screenTimezone: String(row[9] || '').trim(),
    fingerprintHash: String(row[10] || '').trim(),
    status: String(row[11] || 'Pending OTP').trim(),
    otpVerifiedAt: String(row[12] || '').trim(),
    registeredAt: String(row[13] || '').trim(),
    lastSeenAt: String(row[14] || '').trim(),
    loginCount: Number(row[15] || 0),
  };
}

function findDeviceRow_(deviceId, accountType, accountId) {
  const sh = getRegisteredDevicesSheet_();
  const lr = sh.getLastRow();
  if (lr <= 1) return null;
  const rows = sh.getRange(2, 1, lr - 1, REGISTERED_DEVICE_HEADERS.length).getValues();
  const dTarget = String(deviceId || '').trim().toLowerCase();
  const tTarget = String(accountType || '').trim().toLowerCase();
  const aTarget = String(accountId || '').trim().toLowerCase();
  for (let i = 0; i < rows.length; i++) {
    if (
      String(rows[i][0] || '').trim().toLowerCase() === dTarget &&
      String(rows[i][1] || '').trim().toLowerCase() === tTarget &&
      String(rows[i][2] || '').trim().toLowerCase() === aTarget
    ) {
      return { sheet: sh, rowIndex: i + 2, rec: rowToRegisteredDevice_(rows[i]) };
    }
  }
  return null;
}

function getFallbackAdminEmail_() {
  try {
    const s = readSettingsMap_();
    if (s.backupHostEmail && s.backupHostEmail.indexOf('@') > -1) return s.backupHostEmail.trim();
    const stSheet = getStaffSheet_();
    const lr = stSheet.getLastRow();
    if (lr > 1) {
      const rows = stSheet.getRange(2, 1, lr - 1, STAFF_HEADERS.length).getValues();
      for (let i = 0; i < rows.length; i++) {
        const st = rowToStaffInternal_(rows[i]);
        if (st.role === 'Admin' && st.status === 'Active' && st.email && st.email.indexOf('@') > -1) {
          return st.email;
        }
      }
    }
    const initEmail = PropertiesService.getScriptProperties().getProperty('INITIAL_ADMIN_EMAIL');
    if (initEmail && initEmail.indexOf('@') > -1) return initEmail.trim();
  } catch (e) {}
  return '';
}

function sendDeviceOtpEmail_(email, code, displayName, deviceName, deviceId, businessName) {
  try {
    const biz = businessName || 'Coperbyte Technologies';
    const subject = `${biz} — New Device Registration OTP: ${code}`;
    const body =
      `Hello ${displayName},

` +
      `A new device is attempting to access your ${biz} account:
` +
      `• Device: ${deviceName}
` +
      `• Device ID: ${deviceId}
` +
      `• Time (UTC): ${new Date().toISOString()}

` +
      `Enter this 6-digit OTP to confirm and register this device:

` +
      `    ${code}

` +
      `This code expires in 10 minutes. If you do not recognize this device, contact Administration immediately to revoke it.`;
    MailApp.sendEmail(email, subject, body);
    return true;
  } catch (e) {
    return false;
  }
}

function deliverDeviceOtp_(record, displayName, deviceName, deviceId, otpCode, settings) {
  const biz = settings.businessName || 'Coperbyte Technologies';
  const email = String(record.email || '').trim();
  const phone = String(record.phone || '').trim();

  if (email && email.indexOf('@') > -1) {
    if (sendDeviceOtpEmail_(email, otpCode, displayName, deviceName, deviceId, biz)) {
      return { sent: true, channel: 'Email OTP', maskedTarget: maskEmail_(email), devPreviewOtp: '' };
    }
  }
  if (phone && hasTermiiConfigured_()) {
    const smsMsg = `${biz} Device Registration OTP for ${deviceName}: ${otpCode}. Expires in 10 mins.`;
    if (sendTermiiSms_(phone, smsMsg)) {
      return { sent: true, channel: 'SMS OTP', maskedTarget: maskPhone_(phone), devPreviewOtp: '' };
    }
  }
  const adminEmail = getFallbackAdminEmail_();
  if (adminEmail) {
    if (sendDeviceOtpEmail_(adminEmail, otpCode, `${displayName} (via Admin)`, deviceName, deviceId, biz)) {
      return { sent: true, channel: 'Admin Email OTP', maskedTarget: `Admin (${maskEmail_(adminEmail)})`, devPreviewOtp: '' };
    }
  }
  // Safe fallback when neither email nor Termii SMS is configured yet on the account
  return {
    sent: true,
    channel: 'On-Screen / Admin Verification',
    maskedTarget: 'No email/SMS configured on account — use code below or add Email in Admin',
    devPreviewOtp: otpCode,
  };
}

function continueAfterDeviceVerification_(accountType, record, rowIndex) {
  const settings = readSettingsMap_();
  const globalMfaReq = accountType === 'staff'
    ? (settings.staffMfaRequired === undefined ? true : isTrue_(settings.staffMfaRequired))
    : (settings.customerMfaRequired === undefined ? true : isTrue_(settings.customerMfaRequired));

  const requireMfa = globalMfaReq || record.mfaEnabled;
  const displayName = accountType === 'staff' ? record.fullName : record.customerName;
  const accountId = accountType === 'staff' ? record.staffId : record.customerCode;
  const accountLabel = accountType === 'staff' ? record.username : record.customerCode;

  if (requireMfa) {
    const channel = resolveMfaChannel_(record.mfaMethod, record.email, record.phone, record.totpSecret);

    if (channel === 'Authenticator App') {
      if (record.totpSecret) {
        const challengeToken = createChallenge_({
          stage: 'mfa_verify',
          accountType,
          accountId,
          rowIndex,
          channel,
          attempts: 0,
        });
        return jsonOut_({
          status: 'success',
          nextStep: 'mfa_verify',
          mfaChannel: 'Authenticator App',
          maskedTarget: 'Authenticator App (Google / Microsoft / Authy)',
          displayName,
          challengeToken,
        });
      } else {
        const pendingSecret = generateBase32Secret_(20);
        const otpauthUri = buildOtpAuthUri_(settings.businessName || 'Coperbyte Technologies', accountLabel, pendingSecret);
        const challengeToken = createChallenge_({
          stage: 'mfa_enroll',
          accountType,
          accountId,
          rowIndex,
          channel: 'Authenticator App',
          pendingTotpSecret: pendingSecret,
          attempts: 0,
        });
        return jsonOut_({
          status: 'success',
          nextStep: 'mfa_enroll',
          mfaChannel: 'Authenticator App',
          displayName,
          totpSecret: pendingSecret,
          otpauthUri,
          challengeToken,
        });
      }
    }

    const otpCode = String(Math.floor(100000 + Math.random() * 900000));
    let sent = false;
    let maskedTarget = '';
    if (channel === 'Email OTP') {
      sent = sendOtpEmail_(record.email, otpCode, displayName, settings.businessName);
      maskedTarget = maskEmail_(record.email);
    } else if (channel === 'SMS OTP') {
      const smsMsg = `${settings.businessName || 'Coperbyte Technologies'} login code: ${otpCode}. Expires in 5 mins.`;
      sent = sendTermiiSms_(record.phone, smsMsg);
      maskedTarget = maskPhone_(record.phone);
    }

    if (!sent) {
      const pendingSecret = generateBase32Secret_(20);
      const otpauthUri = buildOtpAuthUri_(settings.businessName || 'Coperbyte Technologies', accountLabel, pendingSecret);
      const challengeToken = createChallenge_({
        stage: 'mfa_enroll',
        accountType,
        accountId,
        rowIndex,
        channel: 'Authenticator App',
        pendingTotpSecret: pendingSecret,
        attempts: 0,
      });
      return jsonOut_({
        status: 'success',
        nextStep: 'mfa_enroll',
        mfaChannel: 'Authenticator App',
        displayName,
        totpSecret: pendingSecret,
        otpauthUri,
        notice: `${channel} delivery failed; switched to Authenticator App enrollment.`,
        challengeToken,
      });
    }

    const challengeToken = createChallenge_({
      stage: 'mfa_verify',
      accountType,
      accountId,
      rowIndex,
      channel,
      otpHash: hashSecret_(otpCode),
      otpExpiresAt: Date.now() + OTP_TTL_SECONDS * 1000,
      lastSentAt: Date.now(),
      attempts: 0,
    });

    return jsonOut_({
      status: 'success',
      nextStep: 'mfa_verify',
      mfaChannel: channel,
      maskedTarget,
      displayName,
      challengeToken,
    });
  }

  return finalizeOrForcePasswordChange_(accountType, record, rowIndex);
}

function issueAuthStepResponse_(accountType, record, rowIndex, deviceInfo) {
  const settings = readSettingsMap_();
  const deviceRegReq = settings.deviceRegistrationRequired === undefined ? true : isTrue_(settings.deviceRegistrationRequired);
  const displayName = accountType === 'staff' ? record.fullName : record.customerName;
  const accountId = accountType === 'staff' ? record.staffId : record.customerCode;
  const accountRole = accountType === 'staff' ? record.role : 'Customer';
  const acctTypeLabel = accountType === 'staff' ? 'Staff' : 'Customer';

  const dInfo = deviceInfo && typeof deviceInfo === 'object' ? deviceInfo : {};
  const deviceId = String(dInfo.deviceId || '').trim();

  if (deviceRegReq && deviceId) {
    const deviceName = String(dInfo.deviceName || `${dInfo.browser || 'Browser'} on ${dInfo.os || 'Device'}`).trim().slice(0, 80);
    const browser = String(dInfo.browser || 'Unknown').trim().slice(0, 40);
    const osName = String(dInfo.os || 'Unknown').trim().slice(0, 40);
    const deviceType = String(dInfo.deviceType || 'Desktop').trim().slice(0, 20);
    const screenTz = String(dInfo.screenTimezone || '').trim().slice(0, 60);
    const fpHash = String(dInfo.fingerprintHash || '').trim().slice(0, 64);
    const nowIso = new Date().toISOString();

    const foundDev = findDeviceRow_(deviceId, acctTypeLabel, accountId);
    if (foundDev && foundDev.rec.status === 'Revoked') {
      logAudit_(displayName, accountRole, 'DEVICE_BLOCKED', `Blocked login from revoked device ${deviceId} (${foundDev.rec.deviceName})`);
      return jsonOut_({
        status: 'error',
        message: `Access denied: This device (${foundDev.rec.deviceName} / ${deviceId}) has been revoked by Administration. Contact Super Admin to restore access.`,
      });
    }

    if (foundDev && foundDev.rec.status === 'Verified') {
      // Trusted registered device: update Last Seen & Login Count and continue seamlessly
      foundDev.sheet.getRange(foundDev.rowIndex, 15, 1, 2).setValues([[nowIso, (foundDev.rec.loginCount || 0) + 1]]);
      return continueAfterDeviceVerification_(accountType, record, rowIndex);
    }

    // New or Pending OTP device: register in Registered_Devices and issue 6-digit OTP
    let devRowIdx = -1;
    const devSheet = getRegisteredDevicesSheet_();
    if (foundDev) {
      devRowIdx = foundDev.rowIndex;
      devSheet.getRange(devRowIdx, 6, 1, 7).setValues([[deviceName, browser, osName, deviceType, screenTz, fpHash, 'Pending OTP']]);
      devSheet.getRange(devRowIdx, 15).setValue(nowIso);
    } else {
      devSheet.appendRow([
        deviceId, acctTypeLabel, accountId, displayName, accountRole,
        deviceName, browser, osName, deviceType, screenTz, fpHash,
        'Pending OTP', '', nowIso, nowIso, 0
      ]);
      devRowIdx = devSheet.getLastRow();
      logAudit_(displayName, accountRole, 'DEVICE_OTP_ISSUED', `New device detected: ${deviceName} (${deviceId}) — awaiting 6-digit OTP confirmation`);
    }

    const otpCode = String(Math.floor(100000 + Math.random() * 900000));
    const delivery = deliverDeviceOtp_(record, displayName, deviceName, deviceId, otpCode, settings);

    const challengeToken = createChallenge_({
      stage: 'device_verify',
      accountType,
      accountId,
      rowIndex,
      deviceId,
      deviceRowIndex: devRowIdx,
      deviceName,
      channel: delivery.channel,
      otpHash: hashSecret_(otpCode),
      otpExpiresAt: Date.now() + 600 * 1000, // 10 minutes
      lastSentAt: Date.now(),
      attempts: 0,
    });

    return jsonOut_({
      status: 'success',
      nextStep: 'device_verify',
      deviceId,
      deviceName,
      deviceBrowser: browser,
      deviceOs: osName,
      deviceType,
      mfaChannel: delivery.channel,
      maskedTarget: delivery.maskedTarget,
      devPreviewOtp: delivery.devPreviewOtp || '',
      displayName,
      challengeToken,
    });
  }

  return continueAfterDeviceVerification_(accountType, record, rowIndex);
}

function finalizeOrForcePasswordChange_(accountType, record, rowIndex) {
  if (record.mustChangePassword) {
    const accountId = accountType === 'staff' ? record.staffId : record.customerCode;
    const displayName = accountType === 'staff' ? record.fullName : record.customerName;
    const challengeToken = createChallenge_({
      stage: 'force_password_change',
      accountType,
      accountId,
      rowIndex,
    });
    return jsonOut_({
      status: 'success',
      nextStep: 'force_password_change',
      displayName,
      minLength: MIN_NEW_PASSWORD_LEN,
      challengeToken,
    });
  }

  return issueFullSession_(accountType, record, rowIndex);
}

function issueFullSession_(accountType, record, rowIndex) {
  if (accountType === 'staff') {
    const sheet = getStaffSheet_();
    sheet.getRange(rowIndex, 8).setValue(new Date().toISOString());
    const token = createStaffToken_(record);
    logAudit_(record.fullName, record.role, 'STAFF_LOGIN', `Authenticated (${record.username})`);
    return jsonOut_({
      status: 'success',
      nextStep: 'authenticated',
      token,
      user: { staffId: record.staffId, fullName: record.fullName, username: record.username, role: record.role },
    });
  } else {
    const cSum = syncCustomerCreditUsedCell_(record.customerCode);
    const liveAvail = Math.max(0, Number(record.creditLimit || 0) - cSum.creditUsed);
    logAudit_(record.customerName, 'Customer', 'CUSTOMER_LOGIN', `Authenticated (${record.customerCode})`);
    return jsonOut_({
      status: 'success',
      nextStep: 'authenticated',
      customer: {
        customerCode: record.customerCode,
        customerName: record.customerName,
        phone: record.phone,
        email: record.email,
        defaultNotes: record.defaultNotes,
        creditEnabled: record.creditEnabled,
        creditLimit: record.creditLimit,
        creditTermsDays: record.creditTermsDays,
        creditUsed: cSum.creditUsed,
        availableCredit: liveAvail,
        overdueCount: cSum.overdueCount,
        overdueAmount: cSum.overdueAmount,
      },
    });
  }
}

function fetchRecordByChallenge_(chal) {
  if (chal.accountType === 'staff') {
    const sheet = getStaffSheet_();
    const row = sheet.getRange(chal.rowIndex, 1, 1, STAFF_HEADERS.length).getValues()[0];
    const rec = rowToStaffInternal_(row);
    if (rec.staffId !== chal.accountId) return null;
    return { sheet, rec };
  } else {
    const sheet = getCustomersSheet_();
    const row = sheet.getRange(chal.rowIndex, 1, 1, CUSTOMER_HEADERS.length).getValues()[0];
    const rec = rowToCustomerInternal_(row);
    if (rec.customerCode !== chal.accountId) return null;
    return { sheet, rec };
  }
}

// ============================================================================
// HTTP GET HANDLER
// ============================================================================

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    if (!verifyApiSecret_(p.apiKey)) {
      return jsonOut_({ status: 'error', message: 'Unauthorized API key.' });
    }

    const action = p.action || 'bootstrap';

    if (action === 'license_status') {
      return jsonOut_({ status: 'success', license: verifyAppLicense_() });
    }

    if (action === 'bootstrap') {
      const lic = verifyAppLicense_();
      const sMap = readSettingsMap_();
      delete sMap.licenseKey; // Never expose raw licenseKey in public settings map
      return jsonOut_({
        status: 'success',
        license: lic,
        settings: sMap,
        products: lic.valid ? readProductsList_() : [],
      });
    }

    // Hard server-side subscription license gate for all operational GET endpoints
    const getLicCheck = verifyAppLicense_();
    if (!getLicCheck.valid) {
      return jsonOut_({ status: 'error', code: 'LICENSE_EXPIRED', message: getLicCheck.message, license: getLicCheck });
    }

    if (action === 'track') {
      const q = String(p.q || '').trim().toLowerCase();
      if (!q || q.length < 3) return jsonOut_({ status: 'success', orders: [] });
      const sheet = getOrdersSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'success', orders: [] });
      const allOrders = sheet.getRange(2, 1, lr - 1, ORDER_HEADERS.length).getValues().map(rowToOrder_).reverse();
      const qDigits = normalizeDigits_(q);
      const matches = allOrders.filter(o => {
        const idMatch = o.orderId.toLowerCase() === q || (q.length >= 6 && o.orderId.toLowerCase().includes(q));
        const codeMatch = o.customerCode && o.customerCode.toLowerCase() === q;
        const phoneMatch = qDigits.length >= 7 && normalizeDigits_(o.phone) === qDigits;
        return idMatch || codeMatch || phoneMatch;
      });
      return jsonOut_({ status: 'success', orders: matches.slice(0, 25) });
    }

    if (action === 'track_helpdesk_public') {
      const q = String(p.q || '').trim().toLowerCase();
      if (!q || q.length < 3) return jsonOut_({ status: 'success', tickets: [] });
      const sh = getHelpDeskSheet_();
      const lr = sh.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'success', tickets: [] });
      const all = sh.getRange(2, 1, lr - 1, HELP_DESK_HEADERS.length).getValues().map(rowToHelpDeskTicket_).reverse();
      const qDigits = normalizeDigits_(q);
      const matches = all.filter(t => {
        const idMatch = t.ticketId.toLowerCase() === q || (q.length >= 6 && t.ticketId.toLowerCase().includes(q));
        const nameMatch = t.reporterName.toLowerCase() === q;
        const phoneMatch = qDigits.length >= 7 && normalizeDigits_(t.reporterContact).includes(qDigits);
        return idMatch || nameMatch || phoneMatch;
      }).map(t => ({
        ticketId: t.ticketId,
        createdAt: t.createdAt,
        deskType: t.deskType,
        category: t.category,
        priority: t.priority,
        slaDueAt: t.slaDueAt,
        subject: t.subject,
        status: t.status,
        assignedTech: t.assignedTech,
        assignedRole: t.assignedRole,
        resolutionSummary: t.resolutionSummary,
        resolvedAt: t.resolvedAt,
        linkedWorkOrderId: t.linkedWorkOrderId,
      }));
      return jsonOut_({ status: 'success', tickets: matches.slice(0, 15) });
    }

    if (action === 'track_ticket') {
      const q = String(p.q || '').trim().toLowerCase();
      if (!q || q.length < 3) return jsonOut_({ status: 'success', tickets: [] });
      const sheet = getTicketsSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'success', tickets: [] });
      const allT = sheet.getRange(2, 1, lr - 1, TICKET_HEADERS.length).getValues().map(rowToTicket_).reverse();
      const qDigits = normalizeDigits_(q);
      const matches = allT.filter(t => {
        const tidMatch = t.ticketId.toLowerCase() === q || (q.length >= 6 && t.ticketId.toLowerCase().includes(q));
        const ordMatch = t.orderRef && t.orderRef.toLowerCase() === q;
        const codeMatch = t.customerCode && t.customerCode.toLowerCase() === q;
        const phoneMatch = qDigits.length >= 7 && normalizeDigits_(t.phone) === qDigits;
        return tidMatch || ordMatch || codeMatch || phoneMatch;
      }).map(t => ({
        ticketId: t.ticketId,
        createdAt: t.createdAt,
        channel: t.channel,
        category: t.category,
        priority: t.priority,
        slaDueAt: t.slaDueAt,
        customerName: t.customerName,
        orderRef: t.orderRef,
        subject: t.subject,
        description: t.description,
        assignedRole: t.assignedRole,
        assignedStaffName: t.assignedStaffName,
        status: t.status,
        resolutionType: t.resolutionType,
        resolutionNotes: t.resolutionNotes,
        resolvedAt: t.resolvedAt,
        csatRating: t.csatRating,
      }));
      return jsonOut_({ status: 'success', tickets: matches.slice(0, 20) });
    }

    if (action === 'customer_credit_status') {
      const code = String(p.customerCode || '').trim().toLowerCase();
      if (!code) return jsonOut_({ status: 'error', message: 'Customer code is required.' });
      const cSheet = getCustomersSheet_();
      const cLr = cSheet.getLastRow();
      if (cLr <= 1) return jsonOut_({ status: 'error', message: 'Customer not found.' });
      const rows = cSheet.getRange(2, 1, cLr - 1, CUSTOMER_HEADERS.length).getValues();
      for (let i = 0; i < rows.length; i++) {
        const c = rowToCustomerInternal_(rows[i]);
        if (c.customerCode.toLowerCase() === code) {
          const sum = syncCustomerCreditUsedCell_(c.customerCode);
          return jsonOut_({
            status: 'success',
            credit: {
              customerCode: c.customerCode,
              creditEnabled: c.creditEnabled,
              creditLimit: c.creditLimit,
              creditTermsDays: c.creditTermsDays,
              creditUsed: sum.creditUsed,
              availableCredit: Math.max(0, c.creditLimit - sum.creditUsed),
              overdueCount: sum.overdueCount,
              overdueAmount: sum.overdueAmount,
              unpaidOrders: sum.unpaidOrders,
            },
          });
        }
      }
      return jsonOut_({ status: 'error', message: 'Customer code not found.' });
    }

    const staffSession = verifyStaffToken_(p.token, null);
    if (!staffSession) {
      return jsonOut_({ status: 'error', code: 'UNAUTHORIZED', message: 'Staff session expired. Please sign in again.' });
    }

    if (action === 'list_customer_register') {
      if (CUST_REG_VIEW_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'This role does not have access to the Customer Registration Database.' });
      }
      const sh = getCustomerRegisterSheet_();
      const lr = sh.getLastRow();
      const records = lr > 1 ? sh.getRange(2, 1, lr - 1, CUSTOMER_REGISTER_HEADERS.length).getValues().map(rowToCustomerRegister_).reverse() : [];
      const stSheet = getStaffSheet_();
      const stLr = stSheet.getLastRow();
      const salesReps = stLr > 1
        ? stSheet.getRange(2, 1, stLr - 1, STAFF_HEADERS.length).getValues().map(rowToStaffPublic_)
            .filter(m => m.status === 'Active' && ['Marketer', 'SalesUnit', 'Dispatch', 'CustomerService', 'Admin'].indexOf(m.role) > -1)
            .map(m => ({ staffId: m.staffId, fullName: m.fullName, role: m.role }))
        : [];
      const phSh = getCustomerPhotosSheet_();
      const phLr = phSh.getLastRow();
      const photos = phLr > 1 ? phSh.getRange(2, 1, phLr - 1, CUSTOMER_PHOTO_HEADERS.length).getValues().map(rowToCustomerPhoto_).reverse() : [];
      return jsonOut_({
        status: 'success',
        canRegister: CUST_REG_CREATE_ROLES.indexOf(staffSession.role) > -1,
        canApprove: CUST_REG_APPROVE_ROLES.indexOf(staffSession.role) > -1,
        records,
        salesReps,
        photos,
      });
    }

    if (action === 'list_tickets') {
      const fullHub = TICKET_HUB_ROLES.indexOf(staffSession.role) > -1;
      const sheet = getTicketsSheet_();
      const lr = sheet.getLastRow();
      let tickets = lr > 1 ? sheet.getRange(2, 1, lr - 1, TICKET_HEADERS.length).getValues().map(rowToTicket_).reverse() : [];
      if (!fullHub) {
        // Operational staff see tickets assigned directly to them, routed to their department role, or logged by them
        const myName = String(staffSession.fullName || '').trim().toLowerCase();
        tickets = tickets.filter(t =>
          (t.assignedStaffId && t.assignedStaffId === staffSession.staffId) ||
          (t.assignedRole && t.assignedRole === staffSession.role) ||
          (t.loggedBy && t.loggedBy.trim().toLowerCase() === myName)
        );
      }
      // Return active staff directory for explicit staff assignment dropdowns
      const stSheet = getStaffSheet_();
      const stLr = stSheet.getLastRow();
      const assignableStaff = stLr > 1
        ? stSheet.getRange(2, 1, stLr - 1, STAFF_HEADERS.length).getValues().map(rowToStaffPublic_)
            .filter(m => m.status === 'Active')
            .map(m => ({ staffId: m.staffId, fullName: m.fullName, role: m.role, email: m.email, phone: m.phone }))
        : [];
      return jsonOut_({ status: 'success', fullHub, tickets, assignableStaff });
    }

    if (action === 'list_staff_order_customers') {
      if (STAFF_ORDER_VIEW_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'This role does not have access to the Staff Assisted Ordering module.' });
      }
      const cSheet = getCustomersSheet_();
      const cLr = cSheet.getLastRow();
      const cRows = cLr > 1 ? cSheet.getRange(2, 1, cLr - 1, CUSTOMER_HEADERS.length).getValues() : [];

      const oSheet = getOrdersSheet_();
      const oLr = oSheet.getLastRow();
      const allOrders = oLr > 1 ? oSheet.getRange(2, 1, oLr - 1, ORDER_HEADERS.length).getValues().map(rowToOrder_) : [];
      const todayIso = new Date().toISOString().slice(0, 10);

      // Compute live credit used & overdue counts per customer in a single pass
      const creditMap = {};
      allOrders.forEach(o => {
        if (!o.customerCode || o.paymentType !== 'Credit Purchase' || o.creditApprovalStatus === 'Credit Rejected') return;
        const k = o.customerCode.toLowerCase();
        if (!creditMap[k]) creditMap[k] = { creditUsed: 0, overdueAmount: 0, overdueCount: 0 };
        if (o.balanceDue > 0) {
          creditMap[k].creditUsed = Math.round((creditMap[k].creditUsed + o.balanceDue) * 100) / 100;
          if (o.creditDueDate && o.creditDueDate < todayIso && o.creditApprovalStatus === 'Credit Approved') {
            creditMap[k].overdueAmount = Math.round((creditMap[k].overdueAmount + o.balanceDue) * 100) / 100;
            creditMap[k].overdueCount++;
          }
        }
      });

      const approvedCustomers = cRows.map(rowToCustomerInternal_)
        .filter(c => c.status === 'Approved')
        .map(c => {
          const live = creditMap[c.customerCode.toLowerCase()] || { creditUsed: 0, overdueAmount: 0, overdueCount: 0 };
          return {
            customerCode: c.customerCode,
            customerName: c.customerName,
            phone: c.phone,
            email: c.email,
            defaultNotes: c.defaultNotes,
            creditEnabled: c.creditEnabled,
            creditLimit: c.creditLimit,
            creditTermsDays: c.creditTermsDays,
            creditUsed: live.creditUsed,
            availableCredit: Math.max(0, c.creditLimit - live.creditUsed),
            overdueCount: live.overdueCount,
            overdueAmount: live.overdueAmount,
          };
        })
        .sort((a, b) => a.customerName.localeCompare(b.customerName));

      let staffOrders = allOrders.filter(o => o.placedByStaff || (o.orderSource && o.orderSource.indexOf('Staff Assisted') === 0)).reverse();
      if (staffSession.role === 'Marketer') {
        const myLabel = staffSession.fullName.toLowerCase();
        staffOrders = staffOrders.filter(o => o.placedByStaff.toLowerCase().indexOf(myLabel) > -1);
      }

      return jsonOut_({
        status: 'success',
        canPlaceOrder: STAFF_ORDER_ROLES.indexOf(staffSession.role) > -1,
        customers: approvedCustomers,
        staffOrders: staffOrders.slice(0, 150),
      });
    }

    if (action === 'list_cashier_desk') {
      if (CASHIER_VIEW_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Cashier Counter Desk is restricted to Cashier, Accounts, Executives, Viewer, and Admin roles.' });
      }
      const oSheet = getOrdersSheet_();
      const oLr = oSheet.getLastRow();
      const rawOrders = oLr > 1 ? oSheet.getRange(2, 1, oLr - 1, ORDER_HEADERS.length).getValues().map(rowToOrder_).reverse() : [];

      const cshSheet = getCashierPaymentsSheet_();
      const cshLr = cshSheet.getLastRow();
      const payments = cshLr > 1 ? cshSheet.getRange(2, 1, cshLr - 1, CASHIER_PAYMENT_HEADERS.length).getValues().map(rowToCashierPayment_).reverse() : [];

      const paidByOrder = {};
      payments.forEach(p => {
        if (p.status !== 'Posted') return;
        if (!paidByOrder[p.orderId]) paidByOrder[p.orderId] = { total: 0, count: 0 };
        paidByOrder[p.orderId].total = Math.round((paidByOrder[p.orderId].total + p.amountPaidNow) * 100) / 100;
        paidByOrder[p.orderId].count += 1;
      });

      const enrichedOrders = rawOrders.map(o => {
        const cshInfo = paidByOrder[o.orderId] || { total: 0, count: 0 };
        const isCredit = o.paymentType === 'Credit Purchase';
        const isCounterPay = o.paymentType === 'Pay at Counter' || o.paymentType === 'Pay at Pickup';
        const isRejected = o.status === 'Credit Rejected' || o.creditApprovalStatus === 'Credit Rejected';

        let effectivePaid = o.amountPaid;
        let effectiveBalance = o.balanceDue;

        // If a Bank Transfer / Cash order is still Pending Verification and has zero cashier payments recorded yet,
        // allow the Cashier to collect the full order amount at the counter (customer switched to counter payment).
        if (!isCredit && !isCounterPay && o.status === 'Pending Verification' && cshInfo.count === 0) {
          effectivePaid = 0;
          effectiveBalance = o.totalAmount;
        }

        const isCollectible = !isRejected && effectiveBalance > 0.009 && !(isCredit && o.creditApprovalStatus === 'Pending Credit Approval');

        return {
          ...o,
          cashierPaidTotal: cshInfo.total,
          cashierReceiptsCount: cshInfo.count,
          effectivePaid: effectivePaid,
          effectiveBalanceDue: Math.max(0, Math.round(effectiveBalance * 100) / 100),
          isCollectible: isCollectible,
        };
      });

      return jsonOut_({
        status: 'success',
        canCollect: CASHIER_COLLECT_ROLES.indexOf(staffSession.role) > -1,
        canVoid: ['Admin', 'Accounts'].indexOf(staffSession.role) > -1,
        orders: enrichedOrders,
        payments: payments,
      });
    }

    if (action === 'list_orders') {
      if (['Marketer', 'Storekeeper', 'PreMix', 'Mixer', 'Baker', 'Packaging', 'QAQC', 'FGStore', 'HR'].indexOf(staffSession.role) > -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'This role does not have access to customer dispatch orders.' });
      }
      const sheet = getOrdersSheet_();
      const lr = sheet.getLastRow();
      const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, ORDER_HEADERS.length).getValues() : [];
      const cpSheet = getCreditPaymentsSheet_();
      const cpLr = cpSheet.getLastRow();
      const creditPayments = cpLr > 1 ? cpSheet.getRange(2, 1, cpLr - 1, CREDIT_PAYMENT_HEADERS.length).getValues().map(rowToCreditPayment_).reverse() : [];
      return jsonOut_({ status: 'success', orders: rows.map(rowToOrder_).reverse(), creditPayments });
    }

    if (action === 'list_inventory') {
      if (['Marketer', 'PreMix', 'Mixer', 'Baker', 'Packaging', 'FGStore', 'SalesUnit', 'HR', 'CustomerService'].indexOf(staffSession.role) > -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'This role cannot access Main Store Inventory.' });
      }
      const matSheet = getRawMaterialsSheet_();
      const matLr = matSheet.getLastRow();
      const matRows = matLr > 1 ? matSheet.getRange(2, 1, matLr - 1, RAW_MATERIAL_HEADERS.length).getValues() : [];
      const materials = matRows.map(rowToRawMaterial_);

      const txnSheet = getInventoryTxnsSheet_();
      const txnLr = txnSheet.getLastRow();
      const txnRows = txnLr > 1 ? txnSheet.getRange(2, 1, txnLr - 1, INVENTORY_TXN_HEADERS.length).getValues() : [];
      const transactions = txnRows.map(rowToInventoryTxn_).reverse();

      return jsonOut_({ status: 'success', materials, transactions });
    }

    if (action === 'list_premix') {
      if (['Marketer', 'Mixer', 'Baker', 'Packaging', 'QAQC', 'FGStore', 'SalesUnit', 'HR', 'CustomerService'].indexOf(staffSession.role) > -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'This role cannot access the Pre-Mix Unit module.' });
      }
      const stSheet = getPreMixStockSheet_();
      const stLr = stSheet.getLastRow();
      const stock = stLr > 1 ? stSheet.getRange(2, 1, stLr - 1, PREMIX_STOCK_HEADERS.length).getValues().map(rowToPreMixStock_) : [];

      const recSheet = getPreMixReceivesSheet_();
      const recLr = recSheet.getLastRow();
      const receives = recLr > 1 ? recSheet.getRange(2, 1, recLr - 1, PREMIX_RECEIVE_HEADERS.length).getValues().map(rowToPreMixReceive_).reverse() : [];

      const issSheet = getPreMixIssuesSheet_();
      const issLr = issSheet.getLastRow();
      const issues = issLr > 1 ? issSheet.getRange(2, 1, issLr - 1, PREMIX_ISSUE_HEADERS.length).getValues().map(rowToPreMixIssue_).reverse() : [];

      return jsonOut_({ status: 'success', stock, receives, issues });
    }

    if (action === 'list_mixing') {
      if (['Marketer', 'HR', 'Packaging', 'QAQC', 'FGStore', 'SalesUnit', 'CustomerService'].indexOf(staffSession.role) > -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'This role does not have access to the Mixing Unit module.' });
      }
      const msSheet = getMixingStockSheet_();
      const msLr = msSheet.getLastRow();
      const stock = msLr > 1 ? msSheet.getRange(2, 1, msLr - 1, MIXING_STOCK_HEADERS.length).getValues().map(rowToMixingStock_) : [];

      const mrSheet = getMixingReceivesSheet_();
      const mrLr = mrSheet.getLastRow();
      const receives = mrLr > 1 ? mrSheet.getRange(2, 1, mrLr - 1, MIXING_RECEIVE_HEADERS.length).getValues().map(rowToMixingReceive_).reverse() : [];

      const mbSheet = getMixingBatchesSheet_();
      const mbLr = mbSheet.getLastRow();
      const batches = mbLr > 1 ? mbSheet.getRange(2, 1, mbLr - 1, MIXING_BATCH_HEADERS.length).getValues().map(rowToMixingBatch_).reverse() : [];

      return jsonOut_({ status: 'success', stock, receives, batches });
    }

    if (action === 'list_bakers') {
      if (['Marketer', 'HR', 'Mixer', 'FGStore', 'SalesUnit', 'CustomerService'].indexOf(staffSession.role) > -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'This role cannot access the Bakers Production module.' });
      }
      const bSheet = getBakingBatchesSheet_();
      const bLr = bSheet.getLastRow();
      const batches = bLr > 1 ? bSheet.getRange(2, 1, bLr - 1, BAKING_BATCH_HEADERS.length).getValues().map(rowToBakingBatch_).reverse() : [];

      const fSheet = getFinishedStockSheet_();
      const fLr = fSheet.getLastRow();
      const finishedStock = fLr > 1 ? fSheet.getRange(2, 1, fLr - 1, FINISHED_STOCK_HEADERS.length).getValues().map(rowToFinishedStock_) : [];

      // Expose approved Pre-Mix issues AND approved Mixed Dough Batches so bakers can link their baking runs
      const pSheet = getPreMixIssuesSheet_();
      const pLr = pSheet.getLastRow();
      const approvedPreMixIssues = pLr > 1
        ? pSheet.getRange(2, 1, pLr - 1, PREMIX_ISSUE_HEADERS.length).getValues()
            .map(rowToPreMixIssue_)
            .filter(x => x.approvalStatus === 'Issued to Production')
            .reverse()
            .slice(0, 60)
        : [];

      const mbSheet = getMixingBatchesSheet_();
      const mbLr = mbSheet.getLastRow();
      const approvedDoughBatches = mbLr > 1
        ? mbSheet.getRange(2, 1, mbLr - 1, MIXING_BATCH_HEADERS.length).getValues()
            .map(rowToMixingBatch_)
            .filter(x => x.approvalStatus === 'Handed Over to Bakers')
            .reverse()
            .slice(0, 60)
        : [];

      return jsonOut_({ status: 'success', batches, finishedStock, approvedPreMixIssues, approvedDoughBatches });
    }

    if (action === 'list_packaging') {
      if (['Marketer', 'HR', 'Mixer', 'PreMix', 'SalesUnit', 'CustomerService'].indexOf(staffSession.role) > -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'This role does not have access to Packaging & QA/QC.' });
      }
      const pSheet = getPackagingQaqcSheet_();
      const pLr = pSheet.getLastRow();
      const records = pLr > 1 ? pSheet.getRange(2, 1, pLr - 1, PACKAGING_QAQC_HEADERS.length).getValues().map(rowToPackagingQaqc_).reverse() : [];
      return jsonOut_({ status: 'success', records });
    }

    if (action === 'list_fg_store') {
      if (['Marketer', 'HR', 'Mixer', 'PreMix', 'Baker', 'CustomerService'].indexOf(staffSession.role) > -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'This role does not have access to Finished Goods Store.' });
      }
      const rSheet = getFgReceivesSheet_();
      const rLr = rSheet.getLastRow();
      const receives = rLr > 1 ? rSheet.getRange(2, 1, rLr - 1, FG_RECEIVE_HEADERS.length).getValues().map(rowToFgReceive_).reverse() : [];

      const sSheet = getFgStockSheet_();
      const sLr = sSheet.getLastRow();
      const stock = sLr > 1 ? sSheet.getRange(2, 1, sLr - 1, FG_STOCK_HEADERS.length).getValues().map(rowToFgStock_) : [];

      const iSheet = getFgIssuesSheet_();
      const iLr = iSheet.getLastRow();
      const issues = iLr > 1 ? iSheet.getRange(2, 1, iLr - 1, FG_ISSUE_HEADERS.length).getValues().map(rowToFgIssue_).reverse() : [];

      return jsonOut_({ status: 'success', receives, stock, issues });
    }

    if (action === 'list_sales_unit') {
      if (['HR', 'Mixer', 'PreMix', 'Baker', 'Packaging', 'QAQC'].indexOf(staffSession.role) > -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'This role does not have access to the Sales Unit module.' });
      }
      const rSheet = getSalesReceivesSheet_();
      const rLr = rSheet.getLastRow();
      const receives = rLr > 1 ? rSheet.getRange(2, 1, rLr - 1, SALES_RECEIVE_HEADERS.length).getValues().map(rowToSalesReceive_).reverse() : [];

      const sSheet = getSalesStockSheet_();
      const sLr = sSheet.getLastRow();
      const stock = sLr > 1 ? sSheet.getRange(2, 1, sLr - 1, SALES_STOCK_HEADERS.length).getValues().map(rowToSalesStock_) : [];

      const relSheet = getSalesReleasesSheet_();
      const relLr = relSheet.getLastRow();
      let releases = relLr > 1 ? relSheet.getRange(2, 1, relLr - 1, SALES_RELEASE_HEADERS.length).getValues().map(rowToSalesRelease_).reverse() : [];
      if (staffSession.role === 'Marketer') {
        releases = releases.filter(x =>
          x.recipientType === 'Marketer' &&
          (x.recipientRef === staffSession.staffId || x.recipientName.toLowerCase() === String(staffSession.fullName || '').toLowerCase())
        );
      }

      // Provide quick lookup lists for Customer Orders & Active Marketers
      const oSheet = getOrdersSheet_();
      const oLr = oSheet.getLastRow();
      const activeOrders = oLr > 1
        ? oSheet.getRange(2, 1, oLr - 1, ORDER_HEADERS.length).getValues().map(rowToOrder_)
            .filter(o => o.status !== 'Picked Up')
            .reverse().slice(0, 50)
            .map(o => ({ orderId: o.orderId, customerName: o.customerName, customerCode: o.customerCode, phone: o.phone, totalAmount: o.totalAmount, status: o.status, itemsSummary: o.itemsSummary }))
        : [];

      const stSheet = getStaffSheet_();
      const stLr = stSheet.getLastRow();
      const marketers = stLr > 1
        ? stSheet.getRange(2, 1, stLr - 1, STAFF_HEADERS.length).getValues().map(rowToStaffPublic_)
            .filter(m => m.status === 'Active' && (m.role === 'Marketer' || m.role === 'Dispatch'))
            .map(m => ({ staffId: m.staffId, fullName: m.fullName, role: m.role }))
        : [];

      return jsonOut_({ status: 'success', receives, stock, releases, activeOrders, marketers });
    }

    if (action === 'list_helpdesk') {
      const sh = getHelpDeskSheet_();
      const lr = sh.getLastRow();
      let tickets = lr > 1 ? sh.getRange(2, 1, lr - 1, HELP_DESK_HEADERS.length).getValues().map(rowToHelpDeskTicket_).reverse() : [];
      const fullOversight = HELPDESK_OVERSIGHT_ROLES.indexOf(staffSession.role) > -1;
      const canManageIT = IT_HELPDESK_ROLES.indexOf(staffSession.role) > -1;
      const canManageMaint = MAINT_HELPDESK_ROLES.indexOf(staffSession.role) > -1;
      if (!fullOversight) {
        const myName = String(staffSession.fullName || '').trim().toLowerCase();
        tickets = tickets.filter(t =>
          (t.reporterStaffId && t.reporterStaffId === staffSession.staffId) ||
          (t.reporterName && t.reporterName.trim().toLowerCase() === myName) ||
          (t.assignedTech && t.assignedTech.trim().toLowerCase() === myName)
        );
      }
      const stSheet = getStaffSheet_();
      const stLr = stSheet.getLastRow();
      const assignableTechs = stLr > 1
        ? stSheet.getRange(2, 1, stLr - 1, STAFF_HEADERS.length).getValues().map(rowToStaffPublic_)
            .filter(m => m.status === 'Active' && ['Admin', 'ITSupport', 'Maintenance', 'Dispatch'].indexOf(m.role) > -1)
            .map(m => ({ staffId: m.staffId, fullName: m.fullName, role: m.role }))
        : [];
      const eqSheet = getMaintEquipmentSheet_();
      const eqLr = eqSheet.getLastRow();
      const equipment = eqLr > 1
        ? eqSheet.getRange(2, 1, eqLr - 1, MAINT_EQUIPMENT_HEADERS.length).getValues().map(rowToMaintEquipment_)
            .map(eq => ({ equipmentId: eq.equipmentId, equipmentName: eq.equipmentName, location: eq.location, status: eq.status }))
        : [];
      return jsonOut_({
        status: 'success',
        fullOversight,
        canManageIT,
        canManageMaint,
        tickets,
        assignableTechs,
        equipment,
      });
    }

    if (action === 'list_maintenance') {
      const eqSheet = getMaintEquipmentSheet_();
      const eqLr = eqSheet.getLastRow();
      const equipment = eqLr > 1 ? eqSheet.getRange(2, 1, eqLr - 1, MAINT_EQUIPMENT_HEADERS.length).getValues().map(rowToMaintEquipment_) : [];

      const woSheet = getMaintWorkOrdersSheet_();
      const woLr = woSheet.getLastRow();
      const workOrders = woLr > 1 ? woSheet.getRange(2, 1, woLr - 1, MAINT_WO_HEADERS.length).getValues().map(rowToMaintWorkOrder_).reverse() : [];

      const spSheet = getSparePartsSheet_();
      const spLr = spSheet.getLastRow();
      const spareParts = spLr > 1 ? spSheet.getRange(2, 1, spLr - 1, SPARE_PARTS_HEADERS.length).getValues().map(rowToSparePart_) : [];

      const txSheet = getSparePartsTxnsSheet_();
      const txLr = txSheet.getLastRow();
      const partTxns = txLr > 1 ? txSheet.getRange(2, 1, txLr - 1, SPARE_PARTS_TXN_HEADERS.length).getValues().map(rowToSparePartTxn_).reverse() : [];

      return jsonOut_({
        status: 'success',
        canManage: MAINT_MANAGE_ROLES.indexOf(staffSession.role) > -1,
        canApprove: MAINT_APPROVE_ROLES.indexOf(staffSession.role) > -1,
        canApproveSparePart: SPARE_PART_APPROVE_ROLES.indexOf(staffSession.role) > -1,
        canReleaseSparePart: SPARE_PART_RELEASE_ROLES.indexOf(staffSession.role) > -1,
        equipment,
        workOrders,
        spareParts,
        partTxns: partTxns.slice(0, 300),
      });
    }

    if (action === 'list_expenses') {
      const fullView = ['Admin', 'MD_CEO', 'COO', 'InternalControl', 'InternalControlOfficer1', 'Accounts', 'Dispatch', 'Viewer'].indexOf(staffSession.role) > -1;
      const sheet = getExpensesSheet_();
      const lr = sheet.getLastRow();
      let expenses = lr > 1 ? sheet.getRange(2, 1, lr - 1, EXPENSE_HEADERS.length).getValues().map(rowToExpense_).reverse() : [];
      if (!fullView) {
        expenses = expenses.filter(ex => ex.submittedBy.toLowerCase() === String(staffSession.fullName || '').toLowerCase());
      }
      const cSheet = getCoaSheet_();
      const cLr = cSheet.getLastRow();
      const allAccts = cLr > 1 ? cSheet.getRange(2, 1, cLr - 1, COA_HEADERS.length).getValues().map(rowToCoa_).filter(a => a.active) : [];
      const expenseAccounts = allAccts.filter(a => a.type === 'Expense' || a.type === 'COGS');
      const paymentAccounts = allAccts.filter(a => a.type === 'Asset' && (a.code === '1010' || a.code === '1020' || a.code === '1030' || a.subCategory === 'Current Asset'));
      return jsonOut_({ status: 'success', selfOnly: !fullView, expenses, expenseAccounts, paymentAccounts });
    }

    if (action === 'list_accounting') {
      if (['Admin', 'MD_CEO', 'COO', 'InternalControl', 'InternalControlOfficer1', 'Accounts', 'Viewer'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Accounting & Financial Statements are restricted to Accounts, Viewer, and Admin roles.' });
      }
      const cSheet = getCoaSheet_();
      const cLr = cSheet.getLastRow();
      const accounts = cLr > 1 ? cSheet.getRange(2, 1, cLr - 1, COA_HEADERS.length).getValues().map(rowToCoa_) : [];

      const jSheet = getGlJournalSheet_();
      const jLr = jSheet.getLastRow();
      const journal = jLr > 1 ? jSheet.getRange(2, 1, jLr - 1, GL_JOURNAL_HEADERS.length).getValues().map(rowToGlJournal_).reverse() : [];

      return jsonOut_({ status: 'success', accounts, journal });
    }

    if (action === 'list_hr') {
      const fullAccess = ['Admin', 'MD_CEO', 'COO', 'InternalControl', 'InternalControlOfficer1', 'HR', 'Accounts', 'Viewer'].indexOf(staffSession.role) > -1;
      const eSheet = getHrEmployeesSheet_();
      const eLr = eSheet.getLastRow();
      let employees = eLr > 1 ? eSheet.getRange(2, 1, eLr - 1, HR_EMPLOYEE_HEADERS.length).getValues().map(rowToHrEmployee_) : [];

      const aSheet = getHrAttendanceSheet_();
      const aLr = aSheet.getLastRow();
      let attendance = aLr > 1 ? aSheet.getRange(2, 1, aLr - 1, HR_ATTENDANCE_HEADERS.length).getValues().map(rowToHrAttendance_).reverse() : [];

      const lvSheet = getHrLeavesSheet_();
      const lvLr = lvSheet.getLastRow();
      let leaves = lvLr > 1 ? lvSheet.getRange(2, 1, lvLr - 1, HR_LEAVE_HEADERS.length).getValues().map(rowToHrLeave_).reverse() : [];

      const lnSheet = getHrLoansSheet_();
      const lnLr = lnSheet.getLastRow();
      let loans = lnLr > 1 ? lnSheet.getRange(2, 1, lnLr - 1, HR_LOAN_HEADERS.length).getValues().map(rowToHrLoan_).reverse() : [];

      const pSheet = getHrPayrollSheet_();
      const pLr = pSheet.getLastRow();
      let payroll = pLr > 1 ? pSheet.getRange(2, 1, pLr - 1, HR_PAYROLL_HEADERS.length).getValues().map(rowToHrPayroll_).reverse() : [];

      const phSheet = getHrPhotosSheet_();
      const phLr = phSheet.getLastRow();
      let photos = phLr > 1 ? phSheet.getRange(2, 1, phLr - 1, HR_PHOTO_HEADERS.length).getValues().map(rowToHrPhoto_).reverse() : [];

      let staffAccounts = [];
      if (fullAccess) {
        const sSheet = getStaffSheet_();
        const sLr = sSheet.getLastRow();
        staffAccounts = sLr > 1
          ? sSheet.getRange(2, 1, sLr - 1, STAFF_HEADERS.length).getValues().map(rowToStaffPublic_).map(st => ({
              staffId: st.staffId,
              fullName: st.fullName,
              username: st.username,
              role: st.role,
              status: st.status,
            }))
          : [];
      } else {
        // Strict self-service privacy filter for non-HR staff roles
        const myEmpIds = {};
        const myNameLower = String(staffSession.fullName || '').trim().toLowerCase();
        employees = employees.filter(emp => {
          const match = (emp.staffId && emp.staffId === staffSession.staffId) ||
            (emp.fullName && emp.fullName.trim().toLowerCase() === myNameLower);
          if (match) myEmpIds[emp.employeeId] = true;
          return match;
        });
        attendance = attendance.filter(a => myEmpIds[a.employeeId]);
        leaves = leaves.filter(l => myEmpIds[l.employeeId]);
        loans = loans.filter(l => myEmpIds[l.employeeId]);
        payroll = payroll.filter(p => myEmpIds[p.employeeId] && (p.payrollStatus === 'Paid & Posted' || p.payrollStatus === 'HR Approved'));
        photos = photos.filter(ph => myEmpIds[ph.employeeId]);
      }

      return jsonOut_({
        status: 'success',
        selfServiceOnly: !fullAccess,
        employees,
        attendance: attendance.slice(0, 500),
        leaves,
        loans,
        payroll,
        staffAccounts,
        photos,
      });
    }

    if (action === 'list_marketer_sales') {
      const sheet = getMarketerSalesSheet_();
      const lr = sheet.getLastRow();
      const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, MARKETER_SALES_HEADERS.length).getValues() : [];
      let records = rows.map(rowToMarketerSale_).reverse();
      if (staffSession.role === 'Marketer') {
        records = records.filter(r =>
          r.marketerStaffId === staffSession.staffId ||
          r.marketerName.toLowerCase() === String(staffSession.fullName || '').toLowerCase()
        );
      }
      // Also return active marketers list for Dispatch/Admin dropdowns
      const stSheet = getStaffSheet_();
      const stLr = stSheet.getLastRow();
      const stRows = stLr > 1 ? stSheet.getRange(2, 1, stLr - 1, STAFF_HEADERS.length).getValues() : [];
      const marketers = stRows
        .map(rowToStaffPublic_)
        .filter(m => m.status === 'Active' && (m.role === 'Marketer' || m.role === 'Dispatch'))
        .map(m => ({ staffId: m.staffId, fullName: m.fullName, role: m.role }));

      return jsonOut_({ status: 'success', records, marketers });
    }

    if (FULL_OVERSIGHT_ROLES.indexOf(staffSession.role) === -1) {
      return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Executive, Internal Control, Administrator, or Viewer privileges required.' });
    }

    if (action === 'list_control_flags') {
      const sheet = getControlFlagsSheet_();
      const lr = sheet.getLastRow();
      const flags = lr > 1 ? sheet.getRange(2, 1, lr - 1, CONTROL_FLAG_HEADERS.length).getValues().map(rowToControlFlag_).reverse() : [];
      return jsonOut_({ status: 'success', flags });
    }

    if (action === 'list_staff') {
      const sheet = getStaffSheet_();
      const lr = sheet.getLastRow();
      const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, STAFF_HEADERS.length).getValues() : [];
      return jsonOut_({ status: 'success', staff: rows.map(rowToStaffPublic_) });
    }

    if (action === 'list_customers') {
      const sheet = getCustomersSheet_();
      const lr = sheet.getLastRow();
      const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, CUSTOMER_HEADERS.length).getValues() : [];
      return jsonOut_({ status: 'success', customers: rows.map(rowToCustomerPublic_).reverse() });
    }

    if (action === 'list_backups') {
      const sh = getBackupLogsSheet_();
      const lr = sh.getLastRow();
      const logs = lr > 1 ? sh.getRange(2, 1, lr - 1, BACKUP_LOG_HEADERS.length).getValues().map(rowToBackupLog_).reverse().slice(0, 100) : [];
      return jsonOut_({
        status: 'success',
        config: readBackupConfig_(),
        logs,
      });
    }

    if (action === 'download_backup_json') {
      if (staffSession.role !== 'Admin') {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Super Admin can download raw full-database snapshots.' });
      }
      const backupId = 'BKP-DL-' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
      const snap = buildFullDatabaseSnapshot_(backupId);
      logAudit_(staffSession.fullName, 'Admin', 'DATABASE_BACKUP_DOWNLOAD', `Downloaded local snapshot ${backupId} (${snap.sheetsCount} sheets, ${snap.totalRows} rows)`);
      return jsonOut_({
        status: 'success',
        backupId,
        checksum: snap.checksum,
        sheetsCount: snap.sheetsCount,
        totalRows: snap.totalRows,
        snapshot: snap.snapshot,
      });
    }

    if (action === 'list_devices') {
      const sh = getRegisteredDevicesSheet_();
      const lr = sh.getLastRow();
      const devices = lr > 1 ? sh.getRange(2, 1, lr - 1, REGISTERED_DEVICE_HEADERS.length).getValues().map(rowToRegisteredDevice_).reverse() : [];
      return jsonOut_({ status: 'success', devices });
    }

    if (action === 'list_audit') {
      const sheet = getAuditSheet_();
      const lr = sheet.getLastRow();
      const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, AUDIT_HEADERS.length).getValues() : [];
      return jsonOut_({
        status: 'success',
        logs: rows.map(r => ({
          timestamp: String(r[0] || ''),
          actor: String(r[1] || ''),
          role: String(r[2] || ''),
          action: String(r[3] || ''),
          details: String(r[4] || ''),
        })).reverse().slice(0, 150)
      });
    }

    return jsonOut_({ status: 'error', message: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut_({ status: 'error', message: err.message });
  }
}

// ============================================================================
// HTTP POST HANDLER
// ============================================================================

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    if (!verifyApiSecret_(payload.apiKey)) {
      return jsonOut_({ status: 'error', message: 'Unauthorized API key.' });
    }

    const action = payload.action;

    // Real-Time Backup Watcher: flag database as changed on any data-mutating POST action
    const NON_MUTATING_ACTIONS = ['staff_login', 'customer_login', 'verify_mfa', 'resend_mfa_otp', 'resend_device_otp', 'run_backup_now', 'save_backup_config'];
    if (action && NON_MUTATING_ACTIONS.indexOf(action) === -1) {
      markDatabaseDirty_(action);
    }

    // --- 0A. ACTIVATE / RENEW SUBSCRIPTION LICENSE KEY (Allowed even when expired) ---
    if (action === 'activate_license_key') {
      const rawKey = String(payload.licenseKey || '').trim();
      const check = verifyLicenseKeyString_(rawKey);
      if (!check.valid) {
        return jsonOut_({ status: 'error', message: check.message, license: check });
      }
      saveLicenseKeyToSettings_(rawKey);
      const actor = String(payload.actorName || 'Portal Activation').trim();
      logAudit_(actor, 'License', 'LICENSE_ACTIVATED', `Activated ${check.planName} valid until ${check.expiryDate} (${check.daysRemaining} days)`);
      return jsonOut_({ status: 'success', license: check });
    }

    // --- 0B. WEB DEVELOPER: ISSUE SIGNED LICENSE KEY (Protected by LICENSE_MASTER_SECRET) ---
    if (action === 'developer_issue_license') {
      const providedSecret = String(payload.developerSecret || '').trim();
      const masterSecret = getLicenseMasterSecret_();
      if (!providedSecret || !constantTimeEqual_(providedSecret, masterSecret)) {
        return jsonOut_({ status: 'error', message: 'Invalid Web Developer Master Secret. Check LICENSE_MASTER_SECRET in Apps Script Project Properties.' });
      }
      const expDate = String(payload.expiryDate || '').trim().slice(0, 10);
      const durYears = Number(payload.durationYears || 1);
      if (expDate && !/^\d{4}-\d{2}-\d{2}$/.test(expDate)) {
        return jsonOut_({ status: 'error', message: 'Expiry date must be in YYYY-MM-DD format.' });
      }
      const created = createSignedLicenseKey_({
        expiryDate: expDate || '',
        durationYears: durYears,
        planName: String(payload.planName || '1-Year Annual Subscription').trim(),
        clientName: String(payload.clientName || '').trim(),
        developerContact: String(payload.developerContact || 'Contact Web Developer for Renewal').trim(),
      });
      const verified = verifyLicenseKeyString_(created.licenseKey);
      if (payload.activateNow) {
        if (!verified.valid) {
          return jsonOut_({ status: 'error', message: 'Cannot activate an already-expired date. Pick a future expiry date.' });
        }
        saveLicenseKeyToSettings_(created.licenseKey);
        logAudit_('Web Developer', 'Developer', 'LICENSE_ISSUED_AND_ACTIVATED', `Issued & activated ${verified.planName} expiring ${verified.expiryDate}`);
      } else {
        logAudit_('Web Developer', 'Developer', 'LICENSE_KEY_GENERATED', `Generated signed key expiring ${created.payload.exp}`);
      }
      return jsonOut_({
        status: 'success',
        licenseKey: created.licenseKey,
        license: payload.activateNow ? verified : verifyAppLicense_(),
        generatedInfo: verified,
      });
    }

    // Hard server-side subscription license gate for all operational POST actions
    const postLicCheck = verifyAppLicense_();
    if (!postLicCheck.valid) {
      return jsonOut_({ status: 'error', code: 'LICENSE_EXPIRED', message: postLicCheck.message, license: postLicCheck });
    }

    // --- 1. STAFF LOGIN STEP 1 ---
    if (action === 'staff_login') {
      const sheet = getStaffSheet_();
      const lr = sheet.getLastRow();
      const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, STAFF_HEADERS.length).getValues() : [];
      const uTarget = String(payload.username || '').trim().toLowerCase();
      const pTarget = String(payload.pin || '').trim();

      for (let i = 0; i < rows.length; i++) {
        const st = rowToStaffInternal_(rows[i]);
        if (st.username.toLowerCase() === uTarget) {
          const check = verifySecret_(pTarget, st.pinHash);
          if (check.valid) {
            if (st.status !== 'Active') {
              return jsonOut_({ status: 'error', message: 'This staff account is disabled. Contact Admin.' });
            }
            if (check.needsUpgrade) {
              sheet.getRange(i + 2, 5).setValue(hashSecret_(pTarget));
            }
            return issueAuthStepResponse_('staff', st, i + 2, payload.deviceInfo);
          }
          break;
        }
      }
      return jsonOut_({ status: 'error', message: 'Invalid staff username or password/PIN.' });
    }

    // --- 2. CUSTOMER LOGIN STEP 1 ---
    if (action === 'customer_login') {
      const sheet = getCustomersSheet_();
      const lr = sheet.getLastRow();
      const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, CUSTOMER_HEADERS.length).getValues() : [];
      const idOrPhone = String(payload.identifier || '').trim().toLowerCase();
      const idDigits = normalizeDigits_(idOrPhone);
      const pin = String(payload.accessPin || '').trim();

      for (let i = 0; i < rows.length; i++) {
        const c = rowToCustomerInternal_(rows[i]);
        const codeMatch = c.customerCode.toLowerCase() === idOrPhone;
        const phoneMatch = idDigits.length >= 7 && normalizeDigits_(c.phone) === idDigits;
        if (codeMatch || phoneMatch) {
          const check = verifySecret_(pin, c.accessPinHash);
          if (check.valid) {
            if (c.status === 'Pending Approval') {
              return jsonOut_({ status: 'error', message: 'Your account is awaiting Staff Admin approval.' });
            }
            if (c.status !== 'Approved') {
              return jsonOut_({ status: 'error', message: 'Your customer access is suspended. Contact Finger Chops.' });
            }
            if (check.needsUpgrade) {
              sheet.getRange(i + 2, 5).setValue(hashSecret_(pin));
            }
            return issueAuthStepResponse_('customer', c, i + 2, payload.deviceInfo);
          }
        }
      }
      return jsonOut_({ status: 'error', message: 'Customer Phone/Code or Access PIN not recognized.' });
    }

    // --- 2B. DEVICE REGISTRATION OTP VERIFICATION ---
    if (action === 'verify_device_otp') {
      const chalToken = String(payload.challengeToken || '');
      const chal = readChallenge_(chalToken);
      if (!chal || chal.stage !== 'device_verify') {
        return jsonOut_({ status: 'error', code: 'CHALLENGE_EXPIRED', message: 'Device registration OTP session expired. Please sign in again.' });
      }
      if ((chal.attempts || 0) >= OTP_MAX_ATTEMPTS) {
        deleteChallenge_(chalToken);
        return jsonOut_({ status: 'error', code: 'CHALLENGE_EXPIRED', message: 'Too many invalid device OTP attempts. Please sign in again.' });
      }
      if (Date.now() > Number(chal.otpExpiresAt || 0)) {
        return jsonOut_({ status: 'error', message: 'Device registration OTP expired. Click Resend Device OTP.' });
      }

      const found = fetchRecordByChallenge_(chal);
      if (!found) {
        deleteChallenge_(chalToken);
        return jsonOut_({ status: 'error', message: 'Account not found.' });
      }
      const { rec } = found;
      const codeInput = String(payload.code || '').replace(/\D/g, '');
      if (!verifySecret_(codeInput, chal.otpHash).valid) {
        chal.attempts = (chal.attempts || 0) + 1;
        updateChallenge_(chalToken, chal);
        const remaining = OTP_MAX_ATTEMPTS - chal.attempts;
        return jsonOut_({ status: 'error', message: `Invalid 6-digit device OTP. ${remaining} attempt(s) remaining.` });
      }

      const acctTypeLabel = chal.accountType === 'staff' ? 'Staff' : 'Customer';
      const displayName = chal.accountType === 'staff' ? rec.fullName : rec.customerName;
      const accountRole = chal.accountType === 'staff' ? rec.role : 'Customer';
      const customName = String(payload.deviceLabel || '').trim().slice(0, 80);
      const finalName = customName || chal.deviceName || 'Registered Device';
      const nowIso = new Date().toISOString();

      const devMatch = findDeviceRow_(chal.deviceId, acctTypeLabel, chal.accountId);
      if (devMatch) {
        devMatch.sheet.getRange(devMatch.rowIndex, 6).setValue(finalName);
        devMatch.sheet.getRange(devMatch.rowIndex, 12, 1, 2).setValues([['Verified', nowIso]]);
        devMatch.sheet.getRange(devMatch.rowIndex, 15, 1, 2).setValues([[nowIso, (devMatch.rec.loginCount || 0) + 1]]);
      }

      deleteChallenge_(chalToken);
      logAudit_(displayName, accountRole, 'DEVICE_REGISTERED', `Confirmed & registered device ${chal.deviceId} (${finalName}) via OTP`);
      return continueAfterDeviceVerification_(chal.accountType, rec, chal.rowIndex);
    }

    // --- 2C. RESEND DEVICE REGISTRATION OTP ---
    if (action === 'resend_device_otp') {
      const chalToken = String(payload.challengeToken || '');
      const chal = readChallenge_(chalToken);
      if (!chal || chal.stage !== 'device_verify') {
        return jsonOut_({ status: 'error', code: 'CHALLENGE_EXPIRED', message: 'Device verification session expired. Please sign in again.' });
      }
      if (Date.now() - Number(chal.lastSentAt || 0) < OTP_RESEND_COOLDOWN_MS) {
        return jsonOut_({ status: 'error', message: 'Please wait 30 seconds before requesting another Device OTP.' });
      }
      const found = fetchRecordByChallenge_(chal);
      if (!found) return jsonOut_({ status: 'error', message: 'Account not found.' });
      const { rec } = found;
      const settings = readSettingsMap_();
      const displayName = chal.accountType === 'staff' ? rec.fullName : rec.customerName;
      const otpCode = String(Math.floor(100000 + Math.random() * 900000));
      const delivery = deliverDeviceOtp_(rec, displayName, chal.deviceName || 'New Device', chal.deviceId, otpCode, settings);

      chal.otpHash = hashSecret_(otpCode);
      chal.otpExpiresAt = Date.now() + 600 * 1000;
      chal.lastSentAt = Date.now();
      chal.attempts = 0;
      updateChallenge_(chalToken, chal);
      return jsonOut_({
        status: 'success',
        message: `A fresh 6-digit Device Registration OTP was sent via ${delivery.channel}.`,
        devPreviewOtp: delivery.devPreviewOtp || '',
      });
    }

    // --- 3. MFA VERIFICATION & ENROLLMENT STEP 2 ---
    if (action === 'verify_mfa') {
      const chalToken = String(payload.challengeToken || '');
      const chal = readChallenge_(chalToken);
      if (!chal || (chal.stage !== 'mfa_verify' && chal.stage !== 'mfa_enroll')) {
        return jsonOut_({ status: 'error', code: 'CHALLENGE_EXPIRED', message: 'Verification session expired. Please sign in again.' });
      }
      if ((chal.attempts || 0) >= OTP_MAX_ATTEMPTS) {
        deleteChallenge_(chalToken);
        return jsonOut_({ status: 'error', code: 'CHALLENGE_EXPIRED', message: 'Too many invalid MFA attempts. Please sign in again.' });
      }

      const found = fetchRecordByChallenge_(chal);
      if (!found) {
        deleteChallenge_(chalToken);
        return jsonOut_({ status: 'error', message: 'Account not found.' });
      }
      const { sheet, rec } = found;
      const codeInput = String(payload.code || '').replace(/\D/g, '');
      let valid = false;

      if (chal.stage === 'mfa_enroll' && chal.channel === 'Authenticator App') {
        valid = verifyTotpCode_(chal.pendingTotpSecret, codeInput, chal.accountId);
        if (valid) {
          if (chal.accountType === 'staff') {
            sheet.getRange(chal.rowIndex, 11, 1, 3).setValues([['TRUE', 'Authenticator App', chal.pendingTotpSecret]]);
            logAudit_(rec.fullName, rec.role, 'MFA_ENROLLED', `Enrolled Authenticator App (${rec.username})`);
          } else {
            sheet.getRange(chal.rowIndex, 9, 1, 3).setValues([['TRUE', 'Authenticator App', chal.pendingTotpSecret]]);
            logAudit_(rec.customerName, 'Customer', 'MFA_ENROLLED', `Enrolled Authenticator App (${rec.customerCode})`);
          }
          rec.totpSecret = chal.pendingTotpSecret;
        }
      } else if (chal.channel === 'Authenticator App') {
        valid = verifyTotpCode_(rec.totpSecret, codeInput, chal.accountId);
      } else {
        if (Date.now() > Number(chal.otpExpiresAt || 0)) {
          return jsonOut_({ status: 'error', message: 'Verification code expired. Click Resend Code.' });
        }
        valid = verifySecret_(codeInput, chal.otpHash).valid;
      }

      if (!valid) {
        chal.attempts = (chal.attempts || 0) + 1;
        updateChallenge_(chalToken, chal);
        const remaining = OTP_MAX_ATTEMPTS - chal.attempts;
        return jsonOut_({ status: 'error', message: `Invalid 6-digit code. ${remaining} attempt(s) remaining.` });
      }

      deleteChallenge_(chalToken);
      return finalizeOrForcePasswordChange_(chal.accountType, rec, chal.rowIndex);
    }

    // --- 4. RESEND MFA OTP (EMAIL / SMS) ---
    if (action === 'resend_mfa_otp') {
      const chalToken = String(payload.challengeToken || '');
      const chal = readChallenge_(chalToken);
      if (!chal || chal.stage !== 'mfa_verify' || chal.channel === 'Authenticator App') {
        return jsonOut_({ status: 'error', code: 'CHALLENGE_EXPIRED', message: 'Verification session expired. Please sign in again.' });
      }
      if (Date.now() - Number(chal.lastSentAt || 0) < OTP_RESEND_COOLDOWN_MS) {
        return jsonOut_({ status: 'error', message: 'Please wait 30 seconds before requesting another code.' });
      }
      const found = fetchRecordByChallenge_(chal);
      if (!found) return jsonOut_({ status: 'error', message: 'Account not found.' });
      const { rec } = found;
      const settings = readSettingsMap_();
      const displayName = chal.accountType === 'staff' ? rec.fullName : rec.customerName;
      const otpCode = String(Math.floor(100000 + Math.random() * 900000));

      let sent = false;
      if (chal.channel === 'Email OTP') {
        sent = sendOtpEmail_(rec.email, otpCode, displayName, settings.businessName);
      } else if (chal.channel === 'SMS OTP') {
        const smsMsg = `${settings.businessName || 'Finger Chops'} login code: ${otpCode}. Expires in 5 mins.`;
        sent = sendTermiiSms_(rec.phone, smsMsg);
      }
      if (!sent) return jsonOut_({ status: 'error', message: `Failed to resend ${chal.channel}.` });

      chal.otpHash = hashSecret_(otpCode);
      chal.otpExpiresAt = Date.now() + OTP_TTL_SECONDS * 1000;
      chal.lastSentAt = Date.now();
      chal.attempts = 0;
      updateChallenge_(chalToken, chal);
      return jsonOut_({ status: 'success', message: `A fresh 6-digit code was sent via ${chal.channel}.` });
    }

    // --- 5. ENFORCED FIRST-LOGIN PASSWORD / PIN CHANGE STEP 3 ---
    if (action === 'complete_first_login_password') {
      const chalToken = String(payload.challengeToken || '');
      const chal = readChallenge_(chalToken);
      if (!chal || chal.stage !== 'force_password_change') {
        return jsonOut_({ status: 'error', code: 'CHALLENGE_EXPIRED', message: 'Password change session expired. Please sign in again.' });
      }
      const newPin = String(payload.newPin || '').trim();
      if (newPin.length < MIN_NEW_PASSWORD_LEN) {
        return jsonOut_({ status: 'error', message: `New password/PIN must be at least ${MIN_NEW_PASSWORD_LEN} characters long.` });
      }

      const found = fetchRecordByChallenge_(chal);
      if (!found) {
        deleteChallenge_(chalToken);
        return jsonOut_({ status: 'error', message: 'Account not found.' });
      }
      const { sheet, rec } = found;
      const currentHash = chal.accountType === 'staff' ? rec.pinHash : rec.accessPinHash;
      if (verifySecret_(newPin, currentHash).valid) {
        return jsonOut_({ status: 'error', message: 'Your new password/PIN cannot be the same as your temporary PIN.' });
      }

      const encryptedNew = hashSecret_(newPin);
      if (chal.accountType === 'staff') {
        sheet.getRange(chal.rowIndex, 5).setValue(encryptedNew);
        sheet.getRange(chal.rowIndex, 14).setValue('FALSE');
        rec.mustChangePassword = false;
        logAudit_(rec.fullName, rec.role, 'FIRST_LOGIN_PWD_CHANGE', `Completed forced password change (${rec.username})`);
      } else {
        sheet.getRange(chal.rowIndex, 5).setValue(encryptedNew);
        sheet.getRange(chal.rowIndex, 12).setValue('FALSE');
        rec.mustChangePassword = false;
        logAudit_(rec.customerName, 'Customer', 'FIRST_LOGIN_PWD_CHANGE', `Completed forced password change (${rec.customerCode})`);
      }

      deleteChallenge_(chalToken);
      return issueFullSession_(chal.accountType, rec, chal.rowIndex);
    }

    // --- 6. CUSTOMER SELF-REGISTRATION ACCESS REQUEST ---
    if (action === 'request_customer_access') {
      const sheet = getCustomersSheet_();
      const lr = sheet.getLastRow();
      const newCode = 'FC-C' + String(100 + lr);
      const plainPin = String(Math.floor(100000 + Math.random() * 900000));
      sheet.appendRow([
        newCode,
        String(payload.customerName || '').trim(),
        String(payload.phone || '').trim(),
        String(payload.email || '').trim(),
        hashSecret_(plainPin),
        'Pending Approval',
        String(payload.defaultNotes || '').trim(),
        new Date().toISOString(),
        'TRUE', 'Auto', '', 'TRUE',
        'FALSE', 0, 7, 0
      ]);
      logAudit_(payload.customerName, 'Customer', 'ACCESS_REQUEST', `Requested access (${newCode})`);
      return jsonOut_({ status: 'success', customerCode: newCode, accessPin: plainPin });
    }

    // --- 7. CREATE ORDER ---
    if (action === 'create_order') {
      const settingsMap = readSettingsMap_();
      if (settingsMap.customerAccessMode === 'registered_only' && !payload.customerCode) {
        return jsonOut_({ status: 'error', message: 'Registered customer login is required to place orders.' });
      }
      const liveProducts = readProductsList_();
      const priceMap = {};
      liveProducts.forEach(p => { priceMap[p.id] = p; });

      const verifiedItems = [];
      let totalUnits = 0;
      let totalAmount = 0;
      (payload.items || []).forEach(it => {
        const prod = priceMap[it.id];
        const qty = Math.max(0, parseInt(it.qty, 10) || 0);
        if (prod && prod.active && qty > 0) {
          verifiedItems.push({ id: prod.id, name: prod.name, price: prod.price, qty });
          totalUnits += qty;
          totalAmount += qty * prod.price;
        }
      });
      if (verifiedItems.length === 0) {
        return jsonOut_({ status: 'error', message: 'No valid active products in order.' });
      }

      const rawPayType = String(payload.paymentType || 'Bank Transfer').trim();
      const paymentType = rawPayType === 'Credit Purchase'
        ? 'Credit Purchase'
        : (rawPayType === 'Pay at Counter' ? 'Pay at Counter' : 'Bank Transfer');
      const isCredit = paymentType === 'Credit Purchase';
      const isCounterPay = paymentType === 'Pay at Counter';
      const custCode = String(payload.customerCode || '').trim();
      let creditDueDate = '';
      let creditApprovalStatus = 'N/A';
      let updatedCreditProfile = null;

      if (isCredit) {
        if (!custCode) {
          return jsonOut_({ status: 'error', message: 'Credit Purchase is only available to registered customers with an approved Credit Facility.' });
        }
        const cSheet = getCustomersSheet_();
        const cLr = cSheet.getLastRow();
        let custRec = null;
        if (cLr > 1) {
          const cRows = cSheet.getRange(2, 1, cLr - 1, CUSTOMER_HEADERS.length).getValues();
          for (let i = 0; i < cRows.length; i++) {
            if (String(cRows[i][0]).trim().toLowerCase() === custCode.toLowerCase()) {
              custRec = rowToCustomerInternal_(cRows[i]);
              break;
            }
          }
        }
        if (!custRec || custRec.status !== 'Approved') {
          return jsonOut_({ status: 'error', message: 'Customer account is not active/approved for ordering.' });
        }
        if (!custRec.creditEnabled || !(custRec.creditLimit > 0)) {
          return jsonOut_({ status: 'error', message: 'Your account is not enabled for Credit Purchases. Contact Administration to activate a Credit Limit.' });
        }
        const sum = syncCustomerCreditUsedCell_(custRec.customerCode);
        if (sum.overdueCount > 0) {
          return jsonOut_({ status: 'error', message: `Credit Purchase blocked: You have ${sum.overdueCount} overdue unpaid credit invoice(s) totaling NGN ${sum.overdueAmount.toLocaleString()}. Please settle overdue balance first.` });
        }
        const avail = Math.max(0, custRec.creditLimit - sum.creditUsed);
        if (totalAmount > avail) {
          return jsonOut_({ status: 'error', message: `Order total (NGN ${totalAmount.toLocaleString()}) exceeds your Available Credit Limit (NGN ${avail.toLocaleString()} of NGN ${custRec.creditLimit.toLocaleString()}). Reduce quantity or pay via Bank Transfer.` });
        }
        creditDueDate = addDaysIso_(payload.pickupDate || new Date().toISOString().slice(0, 10), custRec.creditTermsDays);
        creditApprovalStatus = 'Pending Credit Approval';
        updatedCreditProfile = {
          creditEnabled: true,
          creditLimit: custRec.creditLimit,
          creditTermsDays: custRec.creditTermsDays,
          creditUsed: sum.creditUsed + totalAmount,
          availableCredit: Math.max(0, custRec.creditLimit - (sum.creditUsed + totalAmount)),
        };
      }

      const receiptUrl = payload.receiptBase64
        ? saveReceiptToDrive_(payload.receiptBase64, payload.receiptMimeType, payload.receiptName, payload.orderId)
        : '';
      const itemsSummary = verifiedItems.map(i => `${i.name} x${i.qty}`).join('; ');

      getOrdersSheet_().appendRow([
        payload.orderId,
        new Date().toISOString(),
        String(payload.customerName || '').trim(),
        String(payload.phone || '').trim(),
        String(payload.email || '').trim(),
        String(payload.pickupDate || ''),
        String(payload.pickupTime || ''),
        (payload.notifyChannels || []).join(', '),
        itemsSummary,
        totalUnits,
        totalAmount,
        String(payload.paymentRef || (isCredit ? `Credit (Net Due ${creditDueDate})` : (isCounterPay ? 'Pay at Cashier Counter' : ''))).trim(),
        receiptUrl,
        'Pending Verification',
        '',
        '',
        String(payload.notes || '').trim(),
        JSON.stringify(verifiedItems),
        custCode,
        paymentType,
        creditDueDate,
        creditApprovalStatus,
        '',
        (isCredit || isCounterPay) ? 0 : totalAmount,
        (isCredit || isCounterPay) ? totalAmount : 0,
        isCredit ? 'Unpaid' : (isCounterPay ? 'Awaiting Counter Payment' : 'Paid'),
        'Customer Self-Service',
        '',
        'Customer',
      ]);

      if (isCredit && custCode) {
        syncCustomerCreditUsedCell_(custCode);
      }

      logAudit_(payload.customerName, 'Customer', isCredit ? 'NEW_CREDIT_ORDER' : 'NEW_ORDER', `${payload.orderId} [${paymentType}]: ${totalUnits} loaves (NGN ${totalAmount})${isCredit ? ' — Due ' + creditDueDate : ''}`);
      return jsonOut_({
        status: 'success',
        orderId: payload.orderId,
        receiptUrl,
        totalUnits,
        totalAmount,
        items: verifiedItems,
        paymentType,
        creditDueDate,
        creditApprovalStatus,
        balanceDue: (isCredit || isCounterPay) ? totalAmount : 0,
        creditProfile: updatedCreditProfile,
      });
    }

    // --- 7A1. PRE-LOGIN STAFF IT HELP DESK: REPORT LOGIN / PIN / MFA / ACCOUNT LOCKOUT ---
    if (action === 'create_helpdesk_login_issue') {
      const repName = String(payload.reporterName || '').trim();
      const username = String(payload.username || '').trim();
      const contact = String(payload.contact || '').trim();
      const desc = String(payload.description || '').trim();
      if (!repName || !contact) {
        return jsonOut_({ status: 'error', message: 'Your Full Name and Phone / Email are required so IT Support can contact you.' });
      }
      if (!desc) {
        return jsonOut_({ status: 'error', message: 'Please describe the login, PIN, or MFA issue you are experiencing.' });
      }
      const category = String(payload.category || 'Portal Login / PIN / MFA Issue').trim();
      const fullDesc = `${username ? 'Staff Username: ' + username + ' | ' : ''}${desc}`;
      const ticket = createHelpDeskRow_({
        deskType: 'IT Help Desk',
        category: category,
        priority: 'High',
        subject: String(payload.subject || '').trim() || `Login Issue (${username || repName})`,
        description: fullDesc,
        locationRef: String(payload.department || 'Staff Portal Login').trim(),
        reporterStaffId: username,
        reporterName: repName,
        reporterRole: String(payload.department || 'Staff (Pre-Login)').trim(),
        reporterContact: contact,
      });
      return jsonOut_({ status: 'success', ticket });
    }

    // --- 7A2. PUBLIC CUSTOMER WEB PORTAL COMPLAINT SUBMISSION ---
    if (action === 'create_ticket_public') {
      const cName = String(payload.customerName || '').trim();
      const cPhone = String(payload.phone || '').trim();
      const subj = String(payload.subject || '').trim();
      const desc = String(payload.description || '').trim();
      if (!cName || !cPhone) return jsonOut_({ status: 'error', message: 'Customer Name and Phone / WhatsApp number are required.' });
      if (!subj && !desc) return jsonOut_({ status: 'error', message: 'Please describe your complaint or issue.' });
      const res = createUnifiedTicketRow_({
        channel: 'Web Portal',
        category: payload.category || 'General Inquiry / Feedback',
        priority: payload.priority || '',
        customerName: cName,
        phone: cPhone,
        email: payload.email || '',
        customerCode: payload.customerCode || '',
        orderRef: payload.orderRef || '',
        subject: subj || `${payload.category || 'Customer Complaint'}`,
        description: desc,
        evidenceBase64: payload.evidenceBase64 || '',
        evidenceMimeType: payload.evidenceMimeType || '',
        evidenceName: payload.evidenceName || '',
        loggedBy: cName,
        loggedRole: 'Customer',
      });
      return jsonOut_({ status: 'success', ...res });
    }

    // --- 7A3. OMNICHANNEL EXTERNAL WEBHOOK INTAKE (WhatsApp Bot / Email / Social Media — Protected by API_SECRET) ---
    if (action === 'push_omnichannel_ticket') {
      const cName = String(payload.customerName || payload.senderName || 'External Customer').trim();
      const cPhone = String(payload.phone || payload.senderPhone || '').trim();
      const desc = String(payload.description || payload.message || '').trim();
      if (!desc) return jsonOut_({ status: 'error', message: 'Complaint message / description is required.' });
      const res = createUnifiedTicketRow_({
        channel: payload.channel || 'WhatsApp',
        category: payload.category || 'General Inquiry / Feedback',
        priority: payload.priority || 'Medium',
        customerName: cName,
        phone: cPhone,
        email: payload.email || '',
        customerCode: payload.customerCode || '',
        orderRef: payload.orderRef || '',
        subject: payload.subject || `${payload.channel || 'External'} Complaint — ${cName}`,
        description: desc,
        evidenceUrl: payload.evidenceUrl || '',
        assignedRole: payload.assignedRole || '',
        assignedStaffId: payload.assignedStaffId || '',
        loggedBy: String(payload.sourceBot || 'Omnichannel Webhook').trim(),
        loggedRole: 'Integration',
      });
      return jsonOut_({ status: 'success', ...res });
    }

    // --- 7B. REAL-TIME BIOMETRIC ATTENDANCE MACHINE PUSH (Protected by API_SECRET) ---
    if (action === 'push_biometric_punch') {
      const punches = Array.isArray(payload.punches)
        ? payload.punches
        : (payload.biometricId || payload.employeeId ? [payload] : []);
      if (punches.length === 0) {
        return jsonOut_({ status: 'error', message: 'No biometric punch records supplied.' });
      }
      const settingsMap = readSettingsMap_();
      const graceMins = Number(settingsMap.hrLateGraceMins || 15);
      const eSheet = getHrEmployeesSheet_();
      const eLr = eSheet.getLastRow();
      const emps = eLr > 1 ? eSheet.getRange(2, 1, eLr - 1, HR_EMPLOYEE_HEADERS.length).getValues().map(rowToHrEmployee_) : [];
      const byBio = {};
      const byEmp = {};
      emps.forEach(emp => {
        if (emp.biometricId) byBio[emp.biometricId.toLowerCase()] = emp;
        byEmp[emp.employeeId.toLowerCase()] = emp;
      });

      const aSheet = getHrAttendanceSheet_();
      const aLr = aSheet.getLastRow();
      const aRows = aLr > 1 ? aSheet.getRange(2, 1, aLr - 1, HR_ATTENDANCE_HEADERS.length).getValues() : [];
      const existingMap = {};
      aRows.forEach((r, idx) => {
        existingMap[String(r[3]) + '|' + String(r[2])] = { rowNum: idx + 2, rec: rowToHrAttendance_(r) };
      });

      let processed = 0;
      let unmatched = 0;
      punches.forEach(p => {
        const bioKey = String(p.biometricId || '').trim().toLowerCase();
        const empKey = String(p.employeeId || '').trim().toLowerCase();
        const emp = byBio[bioKey] || byEmp[empKey] || null;
        if (!emp) { unmatched++; return; }
        const rawTs = String(p.punchTime || p.timestamp || '').trim();
        const attDate = String(p.attendanceDate || rawTs.slice(0, 10) || new Date().toISOString().slice(0, 10)).trim();
        const hhmmMatch = rawTs.match(/(\d{2}:\d{2})/);
        const punchHHMM = String(p.clockTime || (hhmmMatch ? hhmmMatch[1] : '')).trim();
        const key = emp.employeeId + '|' + attDate;
        const found = existingMap[key];
        const deviceName = String(p.deviceName || payload.deviceName || 'Biometric Device Push').trim();

        if (found) {
          const cur = found.rec;
          let cIn = cur.clockIn;
          let cOut = cur.clockOut;
          if (punchHHMM) {
            if (!cIn || punchHHMM < cIn) { if (cIn && (!cOut || cIn > cOut)) cOut = cIn; cIn = punchHHMM; }
            else if (!cOut || punchHHMM > cOut) { cOut = punchHHMM; }
          }
          const metrics = computeAttendanceMetrics_(emp.workShift, cIn, cOut, 'Auto', graceMins);
          aSheet.getRange(found.rowNum, 9, 1, 7).setValues([[
            cIn, cOut, metrics.hoursWorked, metrics.lateMinutes, metrics.overtimeHours, metrics.status, deviceName
          ]]);
          cur.clockIn = cIn; cur.clockOut = cOut;
        } else {
          const cIn = String(p.clockIn || punchHHMM || '').trim();
          const cOut = String(p.clockOut || '').trim();
          const metrics = computeAttendanceMetrics_(emp.workShift, cIn, cOut, 'Auto', graceMins);
          const logId = 'ATT-' + attDate.replace(/-/g, '') + '-' + Math.floor(1000 + Math.random() * 9000);
          const newRow = [
            logId, new Date().toISOString(), attDate, emp.employeeId, emp.fullName,
            emp.department, emp.biometricId, emp.workShift, cIn, cOut,
            metrics.hoursWorked, metrics.lateMinutes, metrics.overtimeHours,
            metrics.status, deviceName, String(p.notes || '').trim()
          ];
          aSheet.appendRow(newRow);
          existingMap[key] = { rowNum: aSheet.getLastRow(), rec: rowToHrAttendance_(newRow) };
        }
        processed++;
      });

      logAudit_('Attendance Machine', 'Device', 'BIOMETRIC_PUSH', `Processed ${processed} punch(es), ${unmatched} unmatched`);
      return jsonOut_({ status: 'success', processed, unmatched });
    }

    // --- AUTHENTICATED STAFF ACTIONS ---
    const staffSession = verifyStaffToken_(payload.token, null);
    if (!staffSession) {
      return jsonOut_({ status: 'error', code: 'UNAUTHORIZED', message: 'Staff session expired. Please sign in again.' });
    }

    // Strict server-side read-only enforcement for Viewer & separation-of-duties for Executive/InternalControl roles
    if (staffSession.role === 'Viewer' && ['create_helpdesk_ticket', 'update_helpdesk_ticket'].indexOf(action) === -1) {
      return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Read-only Viewer accounts cannot create, modify, or approve records.' });
    }
    if (EXECUTIVE_ROLES.indexOf(staffSession.role) > -1 && ['create_control_flag', 'update_control_flag', 'create_ticket_staff', 'update_ticket', 'approve_spare_part_request', 'approve_customer_registration', 'create_helpdesk_ticket', 'update_helpdesk_ticket'].indexOf(action) === -1) {
      return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: `Governance Control: ${staffSession.role} has read-only operational oversight and may only log or update Internal Control Findings & Executive Directives.` });
    }


    // --- 7B1. STAFF HELP DESK: LOG NEW IT OR MAINTENANCE HELP DESK TICKET (ANY STAFF) ---
    if (action === 'create_helpdesk_ticket') {
      const desc = String(payload.description || '').trim();
      const subj = String(payload.subject || '').trim();
      if (!subj && !desc) return jsonOut_({ status: 'error', message: 'Please enter a subject and description of the issue.' });
      const ticket = createHelpDeskRow_({
        deskType: payload.deskType || 'IT Help Desk',
        category: payload.category || '',
        priority: payload.priority || 'Medium',
        subject: subj,
        description: desc,
        locationRef: payload.locationRef || '',
        equipmentId: payload.equipmentId || '',
        evidenceBase64: payload.evidenceBase64 || '',
        evidenceMimeType: payload.evidenceMimeType || '',
        evidenceName: payload.evidenceName || '',
        reporterStaffId: staffSession.staffId,
        reporterName: staffSession.fullName,
        reporterRole: staffSession.role,
        reporterContact: String(payload.reporterContact || '').trim(),
      });
      return jsonOut_({ status: 'success', ticket });
    }

    // --- 7B1B. STAFF HELP DESK: UPDATE / ASSIGN / COMMENT / RESOLVE / CONVERT TO WORK ORDER ---
    if (action === 'update_helpdesk_ticket') {
      const ticketId = String(payload.ticketId || '').trim();
      if (!ticketId) return jsonOut_({ status: 'error', message: 'Ticket ID is required.' });
      const sh = getHelpDeskSheet_();
      const lr = sh.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Help Desk ticket not found.' });
      const ids = sh.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === ticketId) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: `Ticket "${ticketId}" not found.` });

      const cur = rowToHelpDeskTicket_(sh.getRange(targetRow, 1, 1, HELP_DESK_HEADERS.length).getValues()[0]);
      const isDeskAgent = cur.deskType === 'IT Help Desk'
        ? IT_HELPDESK_ROLES.indexOf(staffSession.role) > -1
        : MAINT_HELPDESK_ROLES.indexOf(staffSession.role) > -1;
      const isReporter = (cur.reporterStaffId && cur.reporterStaffId === staffSession.staffId) ||
        (cur.reporterName && cur.reporterName.toLowerCase() === String(staffSession.fullName || '').toLowerCase());

      if (!isDeskAgent && !isReporter) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'You can only comment on your own reported tickets or manage tickets for your Help Desk.' });
      }

      const nowIso = new Date().toISOString();
      const comment = String(payload.comment || '').trim();
      const changes = [];

      let nextPriority = cur.priority;
      let nextSlaDue = cur.slaDueAt;
      let nextStatus = cur.status;
      let nextAssignedTech = cur.assignedTech;
      let nextLinkedWo = cur.linkedWorkOrderId;
      let nextResSummary = cur.resolutionSummary;
      let nextRootCause = cur.rootCause;
      let nextResolvedBy = cur.resolvedBy;
      let nextResolvedAt = cur.resolvedAt;
      let nextRating = cur.staffRating;

      if (isDeskAgent) {
        if (payload.priority && ['Critical', 'High', 'Medium', 'Low'].indexOf(String(payload.priority)) > -1 && payload.priority !== cur.priority) {
          nextPriority = String(payload.priority);
          const baseMs = cur.createdAt ? new Date(cur.createdAt).getTime() : Date.now();
          nextSlaDue = computeSlaDueIso_(nextPriority, isNaN(baseMs) ? Date.now() : baseMs);
          changes.push(`Priority: ${cur.priority} -> ${nextPriority}`);
        }
        if (payload.assignedTech !== undefined && String(payload.assignedTech).trim() !== cur.assignedTech) {
          nextAssignedTech = String(payload.assignedTech).trim();
          changes.push(`Assigned to ${nextAssignedTech || 'Unassigned'}`);
          if (cur.status === 'Open' && nextAssignedTech && (!payload.status || payload.status === 'Open')) {
            nextStatus = 'Assigned';
          }
        }
        const validSt = ['Open', 'Assigned', 'In Progress', 'Waiting on Staff', 'Escalated', 'Resolved', 'Closed'];
        if (payload.status && validSt.indexOf(String(payload.status)) > -1 && payload.status !== nextStatus) {
          nextStatus = String(payload.status);
          changes.push(`Status: ${cur.status} -> ${nextStatus}`);
        }
        if (payload.resolutionSummary !== undefined) nextResSummary = String(payload.resolutionSummary || '').trim();
        if (payload.rootCause !== undefined) nextRootCause = String(payload.rootCause || '').trim();
        if ((nextStatus === 'Resolved' || nextStatus === 'Closed') && !nextResolvedBy) {
          nextResolvedBy = `${staffSession.fullName} (${staffSession.role})`;
          nextResolvedAt = nowIso;
        }

        // Optional 1-click conversion of Maintenance Help Desk ticket -> formal Maintenance Work Order (MNT-...)
        if (payload.convertToWorkOrder && cur.deskType === 'Maintenance Help Desk' && !nextLinkedWo) {
          const repDate = nowIso.slice(0, 10);
          const woId = 'MNT-' + repDate.replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);
          getMaintWorkOrdersSheet_().appendRow([
            woId, nowIso, repDate, cur.equipmentId || '',
            cur.locationRef || cur.subject || 'Bakery Equipment',
            cur.locationRef || 'Main Bakery',
            cur.category || 'Corrective Repair',
            nextPriority,
            `[From Help Desk ${cur.ticketId}] ${cur.subject}: ${cur.description}`,
            cur.evidenceUrl || '',
            cur.reporterName, cur.reporterRole,
            nextAssignedTech || staffSession.fullName,
            'Diagnosing', '', '', 0, 0, 0, 0, 'Bank Transfer', '', '', '',
            `Escalated from Maintenance Help Desk ${cur.ticketId}`, '[]'
          ]);
          nextLinkedWo = woId;
          if (nextStatus === 'Open' || nextStatus === 'Assigned') nextStatus = 'In Progress';
          changes.push(`Converted to Maintenance Work Order ${woId}`);
        }
      } else if (isReporter) {
        if (payload.confirmClose && (cur.status === 'Resolved' || cur.status === 'Waiting on Staff')) {
          nextStatus = 'Closed';
          changes.push('Reporter confirmed fix & closed ticket');
        }
        if (payload.reopenTicket && (cur.status === 'Resolved' || cur.status === 'Closed')) {
          nextStatus = 'Open';
          changes.push('Reporter reopened ticket');
        }
      }

      if (payload.staffRating !== undefined && payload.staffRating !== '') {
        nextRating = Math.max(1, Math.min(5, parseInt(payload.staffRating, 10) || 5));
        changes.push(`Rated ${nextRating}/5`);
      }

      const nextActivity = (cur.activity || []).slice();
      if (comment || changes.length > 0) {
        nextActivity.push({
          at: nowIso,
          actor: staffSession.fullName,
          role: staffSession.role,
          type: nextStatus === 'Resolved' || nextStatus === 'Closed' ? 'RESOLVED' : (nextStatus === 'Escalated' ? 'ESCALATED' : 'UPDATE'),
          note: [changes.join(' • '), comment].filter(Boolean).join(' — '),
        });
      }

      sh.getRange(targetRow, 5, 1, 2).setValues([[nextPriority, nextSlaDue]]);
      sh.getRange(targetRow, 16, 1, 10).setValues([[
        nextStatus, nextAssignedTech, cur.assignedRole, nextLinkedWo,
        nextResSummary, nextRootCause, nextResolvedBy, nextResolvedAt,
        nextRating, JSON.stringify(nextActivity)
      ]]);

      logAudit_(staffSession.fullName, staffSession.role, 'HELPDESK_TICKET_UPDATED', `${cur.ticketId}: ${changes.join('; ') || comment || 'Updated'}`);
      return jsonOut_({ status: 'success', linkedWorkOrderId: nextLinkedWo });
    }

    // --- 7B2. MAINTENANCE MODULE: ADD / UPDATE EQUIPMENT ASSET ---
    if (action === 'save_maintenance_equipment') {
      if (MAINT_MANAGE_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Maintenance, Storekeeper, Dispatch, or Admin can manage the Equipment Register.' });
      }
      const eq = payload.equipment || {};
      const name = String(eq.equipmentName || '').trim();
      if (!name) return jsonOut_({ status: 'error', message: 'Equipment name is required.' });
      const sheet = getMaintEquipmentSheet_();
      const lr = sheet.getLastRow();
      const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, MAINT_EQUIPMENT_HEADERS.length).getValues() : [];
      let targetRow = -1;
      let existing = null;
      for (let i = 0; i < rows.length; i++) {
        if (eq.equipmentId && String(rows[i][0]) === String(eq.equipmentId)) {
          targetRow = i + 2;
          existing = rowToMaintEquipment_(rows[i]);
          break;
        }
      }
      const nowIso = new Date().toISOString();
      const interval = Math.max(1, parseInt(eq.serviceIntervalDays, 10) || 60);
      const lastSvc = String(eq.lastServicedDate || (existing ? existing.lastServicedDate : '')).trim();
      const nextSvc = String(eq.nextServiceDate || (lastSvc ? addDaysIso_(lastSvc, interval) : '')).trim();
      const status = String(eq.status || (existing ? existing.status : 'Operational')).trim();
      if (targetRow > -1) {
        sheet.getRange(targetRow, 2, 1, 12).setValues([[
          name,
          String(eq.category || existing.category).trim(),
          String(eq.location || '').trim(),
          String(eq.serialNo || '').trim(),
          status,
          lastSvc,
          nextSvc,
          interval,
          String(eq.vendorContact || '').trim(),
          String(eq.notes || '').trim(),
          existing.createdAt || nowIso,
          nowIso,
        ]]);
        logAudit_(staffSession.fullName, staffSession.role, 'MAINT_EQUIPMENT_UPDATED', `${existing.equipmentId} (${name} — ${status})`);
        return jsonOut_({ status: 'success', equipmentId: existing.equipmentId });
      } else {
        const newId = 'EQP-' + String(lr).padStart(3, '0');
        sheet.appendRow([
          newId, name,
          String(eq.category || 'Ovens & Baking').trim(),
          String(eq.location || '').trim(),
          String(eq.serialNo || '').trim(),
          status, lastSvc, nextSvc, interval,
          String(eq.vendorContact || '').trim(),
          String(eq.notes || '').trim(),
          nowIso, nowIso,
        ]);
        logAudit_(staffSession.fullName, staffSession.role, 'MAINT_EQUIPMENT_ADDED', `Added ${newId}: ${name}`);
        return jsonOut_({ status: 'success', equipmentId: newId });
      }
    }

    // --- 7B3. MAINTENANCE MODULE: REPORT NEW MAINTENANCE ISSUE / WORK ORDER (ANY STAFF) ---
    if (action === 'create_maintenance_wo') {
      const desc = String(payload.description || '').trim();
      if (!desc) return jsonOut_({ status: 'error', message: 'Please describe the maintenance issue or fault.' });

      const eqSheet = getMaintEquipmentSheet_();
      const eqLr = eqSheet.getLastRow();
      const eqRows = eqLr > 1 ? eqSheet.getRange(2, 1, eqLr - 1, MAINT_EQUIPMENT_HEADERS.length).getValues() : [];
      let eqRowNum = -1;
      let eqRec = null;
      const eqIdIn = String(payload.equipmentId || '').trim();
      for (let i = 0; i < eqRows.length; i++) {
        if (eqIdIn && String(eqRows[i][0]) === eqIdIn) {
          eqRowNum = i + 2;
          eqRec = rowToMaintEquipment_(eqRows[i]);
          break;
        }
      }

      const eqName = eqRec ? eqRec.equipmentName : (String(payload.equipmentName || '').trim() || 'General Bakery Facility');
      const loc = String(payload.location || (eqRec ? eqRec.location : '') || 'Main Bakery').trim();
      const issueType = String(payload.issueType || 'Corrective Repair').trim();
      const priority = ['Critical', 'High', 'Medium', 'Low'].indexOf(String(payload.priority || '')) > -1 ? String(payload.priority) : 'Medium';
      const nowIso = new Date().toISOString();
      const repDate = String(payload.reportedDate || nowIso.slice(0, 10)).trim();
      const woId = 'MNT-' + repDate.replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);
      const photoUrl = payload.photoBase64
        ? saveMaintenancePhotoToDrive_(payload.photoBase64, payload.photoMimeType, payload.photoName, woId)
        : '';

      getMaintWorkOrdersSheet_().appendRow([
        woId, nowIso, repDate, eqRec ? eqRec.equipmentId : '', eqName, loc,
        issueType, priority, desc, photoUrl,
        staffSession.fullName, staffSession.role,
        String(payload.assignedTech || (eqRec ? eqRec.vendorContact : '')).trim(),
        'Reported', '', '', 0, 0, 0, 0, 'Bank Transfer', '', '', '',
        String(payload.notes || '').trim(), '[]'
      ]);

      // Auto-flag equipment status on breakdowns / critical issues
      if (eqRowNum > -1 && (issueType === 'Breakdown / Emergency' || priority === 'Critical' || priority === 'High')) {
        const nextEqSt = issueType === 'Breakdown / Emergency' || priority === 'Critical' ? 'Under Repair' : 'Needs Attention';
        eqSheet.getRange(eqRowNum, 6).setValue(nextEqSt);
        eqSheet.getRange(eqRowNum, 13).setValue(nowIso);
      }

      logAudit_(staffSession.fullName, staffSession.role, 'MAINT_WO_CREATED', `${woId} [${priority} / ${issueType}] ${eqName}: ${desc.slice(0, 100)}`);
      return jsonOut_({ status: 'success', workOrderId: woId, photoUrl });
    }

    // --- 7B4. MAINTENANCE MODULE: UPDATE DIAGNOSIS, REPAIR PROGRESS & SIGN-OFF ---
    if (action === 'update_maintenance_wo') {
      if (MAINT_MANAGE_ROLES.indexOf(staffSession.role) === -1 && MAINT_APPROVE_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Maintenance, Dispatch, Storekeeper, Accounts, or Admin can update repair work orders.' });
      }
      const woId = String(payload.workOrderId || '').trim();
      const sheet = getMaintWorkOrdersSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Work order not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === woId) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Work Order ID not found.' });

      const cur = rowToMaintWorkOrder_(sheet.getRange(targetRow, 1, 1, MAINT_WO_HEADERS.length).getValues()[0]);
      const validStatuses = ['Reported', 'Diagnosing', 'Awaiting Spare Parts', 'In Repair', 'Pending Sign-Off', 'Completed', 'Closed'];
      const nextStatus = payload.status && validStatuses.indexOf(String(payload.status)) > -1 ? String(payload.status) : cur.status;

      if ((nextStatus === 'Completed' || nextStatus === 'Closed') && MAINT_APPROVE_ROLES.indexOf(staffSession.role) === -1 && staffSession.role !== 'Maintenance') {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Maintenance, Dispatch, Accounts, or Admin can sign off completed repairs.' });
      }

      const assignedTech = payload.assignedTech !== undefined ? String(payload.assignedTech).trim() : cur.assignedTech;
      const diagnosis = payload.diagnosis !== undefined ? String(payload.diagnosis).trim() : cur.diagnosis;
      const repairAction = payload.repairAction !== undefined ? String(payload.repairAction).trim() : cur.repairAction;
      const downtimeHours = payload.downtimeHours !== undefined && payload.downtimeHours !== '' ? Math.max(0, Number(payload.downtimeHours)) : cur.downtimeHours;
      const laborCost = payload.laborCost !== undefined && payload.laborCost !== '' ? Math.max(0, Number(payload.laborCost)) : cur.laborCost;
      const partsCost = cur.partsCost;
      const totalCost = Math.round((laborCost + partsCost) * 100) / 100;
      const paymentMethod = String(payload.paymentMethod || cur.paymentMethod || 'Bank Transfer').trim();
      const notes = payload.notes !== undefined ? String(payload.notes).trim() : cur.notes;

      const nowIso = new Date().toISOString();
      const isFinishing = (nextStatus === 'Completed' || nextStatus === 'Closed');
      const approvedBy = isFinishing ? (cur.approvedBy || `${staffSession.fullName} (${staffSession.role})`) : cur.approvedBy;
      const completedAt = isFinishing ? (cur.completedAt || nowIso) : cur.completedAt;
      let glEntryId = cur.glEntryId;

      // Auto-post GL 6040 when Completed/Closed with Total Repair Cost > 0
      if (isFinishing && totalCost > 0 && !glEntryId) {
        const payAcct = paymentMethodToCashAccount_(paymentMethod);
        const glRes = safeAutoPostGl_({
          entryDate: nowIso.slice(0, 10),
          sourceModule: 'Maintenance',
          sourceRefId: cur.workOrderId,
          description: `Equipment Repair (${cur.equipmentName}) — ${cur.issueType}`,
          postedBy: staffSession.fullName,
          postedRole: staffSession.role,
          lines: [
            { accountCode: '6040', debit: totalCost, credit: 0, memo: `Labor ${laborCost} + Parts ${partsCost}` },
            { accountCode: payAcct, debit: 0, credit: totalCost, memo: `${assignedTech || 'Maintenance'} (${paymentMethod})` },
          ],
        });
        if (glRes && glRes.entryId) glEntryId = glRes.entryId;
      }

      sheet.getRange(targetRow, 13, 1, 13).setValues([[
        assignedTech, nextStatus, diagnosis, repairAction, downtimeHours,
        laborCost, partsCost, totalCost, paymentMethod, approvedBy, completedAt, glEntryId, notes
      ]]);

      // Sync Equipment Register status & service dates
      if (cur.equipmentId) {
        const eqSheet = getMaintEquipmentSheet_();
        const eqLr = eqSheet.getLastRow();
        if (eqLr > 1) {
          const eqRows = eqSheet.getRange(2, 1, eqLr - 1, MAINT_EQUIPMENT_HEADERS.length).getValues();
          for (let i = 0; i < eqRows.length; i++) {
            if (String(eqRows[i][0]) === cur.equipmentId) {
              const eqRec = rowToMaintEquipment_(eqRows[i]);
              if (isFinishing) {
                const todayIso = nowIso.slice(0, 10);
                const nextSvc = addDaysIso_(todayIso, eqRec.serviceIntervalDays || 60);
                eqSheet.getRange(i + 2, 6, 1, 3).setValues([['Operational', todayIso, nextSvc]]);
              } else if (nextStatus === 'In Repair' || nextStatus === 'Awaiting Spare Parts' || nextStatus === 'Diagnosing') {
                eqSheet.getRange(i + 2, 6).setValue('Under Repair');
              }
              eqSheet.getRange(i + 2, 13).setValue(nowIso);
              break;
            }
          }
        }
      }

      logAudit_(staffSession.fullName, staffSession.role, isFinishing ? 'MAINT_WO_COMPLETED' : 'MAINT_WO_UPDATED', `${cur.workOrderId} (${cur.equipmentName}) -> ${nextStatus} | Total Cost: NGN ${totalCost}`);
      return jsonOut_({ status: 'success', totalCost, glEntryId });
    }

    // --- 7B5. MAINTENANCE MODULE: ADD / UPDATE SPARE PART CATALOG ---
    if (action === 'save_spare_part') {
      if (MAINT_MANAGE_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Maintenance, Storekeeper, Dispatch, or Admin can manage Spare Parts.' });
      }
      const sp = payload.part || {};
      const name = String(sp.partName || '').trim();
      if (!name) return jsonOut_({ status: 'error', message: 'Spare part name is required.' });
      const sheet = getSparePartsSheet_();
      const lr = sheet.getLastRow();
      const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, SPARE_PARTS_HEADERS.length).getValues() : [];
      let targetRow = -1;
      let existing = null;
      for (let i = 0; i < rows.length; i++) {
        if (sp.partId && String(rows[i][0]) === String(sp.partId)) {
          targetRow = i + 2;
          existing = rowToSparePart_(rows[i]);
          break;
        }
      }
      const minLvl = Math.max(0, Number(sp.reorderLevel || 0));
      const maxLvl = Math.max(minLvl, Number(sp.maxLevel || 0));
      const unitCost = Math.max(0, Number(sp.unitCost || 0));
      const activeStr = sp.active === false ? 'FALSE' : 'TRUE';
      if (targetRow > -1) {
        const curStock = existing.currentStock;
        const val = Math.round(curStock * unitCost);
        const st = computeStockStatus_(curStock, minLvl, maxLvl);
        sheet.getRange(targetRow, 2, 1, 14).setValues([[
          name,
          String(sp.category || existing.category).trim(),
          String(sp.compatibleEquipment || '').trim(),
          String(sp.unit || existing.unit).trim(),
          curStock, minLvl, maxLvl, unitCost, val, st,
          String(sp.storageBin || '').trim(),
          String(sp.supplier || '').trim(),
          existing.lastRestockedAt,
          activeStr
        ]]);
        logAudit_(staffSession.fullName, staffSession.role, 'SPARE_PART_UPDATED', `${existing.partId} (${name}) — Cost: NGN ${unitCost}`);
        return jsonOut_({ status: 'success', partId: existing.partId });
      } else {
        const newId = 'PRT-' + String(lr).padStart(3, '0');
        const initQty = Math.max(0, Number(sp.initialStock || 0));
        const val = Math.round(initQty * unitCost);
        const st = computeStockStatus_(initQty, minLvl, maxLvl);
        sheet.appendRow([
          newId, name,
          String(sp.category || 'General').trim(),
          String(sp.compatibleEquipment || '').trim(),
          String(sp.unit || 'Piece').trim(),
          initQty, minLvl, maxLvl, unitCost, val, st,
          String(sp.storageBin || 'Maint Store').trim(),
          String(sp.supplier || '').trim(),
          initQty > 0 ? new Date().toISOString() : '',
          activeStr
        ]);
        logAudit_(staffSession.fullName, staffSession.role, 'SPARE_PART_ADDED', `Added ${newId}: ${name} (Init Qty: ${initQty})`);
        return jsonOut_({ status: 'success', partId: newId });
      }
    }

    // --- 7B6. MAINTENANCE MODULE: SPARE PART REQUEST (TO STORE) / RESTOCK / ADJUSTMENT ---
    if (action === 'create_spare_part_txn') {
      if (MAINT_MANAGE_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Maintenance Manager, Storekeeper, Dispatch, or Admin can log spare part requests and stock movements.' });
      }
      const txnType = String(payload.txnType || 'Issued to Repair (Replacement)').trim();
      if (['Restock (Purchase)', 'Issued to Repair (Replacement)', 'Stock Adjustment'].indexOf(txnType) === -1) {
        return jsonOut_({ status: 'error', message: 'Invalid spare part transaction type.' });
      }
      if ((txnType === 'Restock (Purchase)' || txnType === 'Stock Adjustment') && SPARE_PART_RELEASE_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Store Officer (Storekeeper) or Admin can restock or adjust Spare Parts Store Inventory.' });
      }

      const spSheet = getSparePartsSheet_();
      const spLr = spSheet.getLastRow();
      const spRows = spLr > 1 ? spSheet.getRange(2, 1, spLr - 1, SPARE_PARTS_HEADERS.length).getValues() : [];
      let spRowNum = -1;
      let part = null;
      for (let i = 0; i < spRows.length; i++) {
        if (String(spRows[i][0]) === String(payload.partId)) {
          spRowNum = i + 2;
          part = rowToSparePart_(spRows[i]);
          break;
        }
      }
      if (!part) return jsonOut_({ status: 'error', message: 'Spare part not found.' });

      const qty = Number(payload.quantity || 0);
      if (txnType === 'Stock Adjustment') {
        if (qty === 0) return jsonOut_({ status: 'error', message: 'Adjustment quantity cannot be zero.' });
      } else {
        if (!(qty > 0)) return jsonOut_({ status: 'error', message: 'Quantity must be greater than zero.' });
      }

      const unitCost = payload.unitCost !== undefined && payload.unitCost !== '' ? Math.max(0, Number(payload.unitCost)) : part.unitCost;
      const totalCost = Math.round(Math.abs(qty) * unitCost * 100) / 100;
      const nowIso = new Date().toISOString();
      const bDate = String(payload.businessDate || nowIso.slice(0, 10)).trim();
      const txnId = 'PTX-' + bDate.replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);
      const woId = String(payload.workOrderId || '').trim();
      let equipName = String(payload.equipmentName || '').trim();
      const oldPartReturned = txnType === 'Issued to Repair (Replacement)' ? String(payload.oldPartReturned || 'Yes').trim() : 'N/A';
      const techOrSupplier = String(payload.techOrSupplier || staffSession.fullName).trim();
      const notes = String(payload.notes || '').trim();

      // CONTROL GATE: Spare Part Replacement Requests from Maintenance Manager to Store Inventory
      // MUST be approved by Internal Control Officer 1 or GICM BEFORE Store Officer releases the part!
      if (txnType === 'Issued to Repair (Replacement)') {
        if (qty > part.currentStock) {
          return jsonOut_({ status: 'error', message: `Insufficient spare part stock in Store Inventory for ${part.partName}. Available: ${part.currentStock} ${part.unit}.` });
        }
        if (woId && !equipName) {
          const woSheet = getMaintWorkOrdersSheet_();
          const woLr = woSheet.getLastRow();
          if (woLr > 1) {
            const woRows = woSheet.getRange(2, 1, woLr - 1, 5).getValues();
            for (let i = 0; i < woRows.length; i++) {
              if (String(woRows[i][0]) === woId) { equipName = String(woRows[i][4] || ''); break; }
            }
          }
        }
        getSparePartsTxnsSheet_().appendRow([
          txnId, nowIso, bDate, txnType, part.partId, part.partName, part.unit,
          qty, unitCost, totalCost, woId, equipName, oldPartReturned,
          techOrSupplier, '', '', staffSession.fullName, staffSession.role, notes,
          'Pending Internal Control', '', '', '', '', '', ''
        ]);
        logAudit_(staffSession.fullName, staffSession.role, 'SPARE_PART_REQUESTED', `${txnId}: Requested ${qty} ${part.unit} of ${part.partName}${woId ? ' for WO ' + woId : ''} — Pending IC Officer 1 / GICM approval`);
        return jsonOut_({
          status: 'success',
          txnId,
          approvalStatus: 'Pending Internal Control',
          stockAfter: part.currentStock,
          stockStatus: part.stockStatus,
        });
      }

      // Direct Restock (Purchase) or Stock Adjustment by Storekeeper / Admin
      const stockBefore = part.currentStock;
      const stockAfter = stockBefore + qty;
      if (stockAfter < 0) {
        return jsonOut_({ status: 'error', message: `Resulting stock cannot be negative. Available: ${stockBefore} ${part.unit}.` });
      }
      const nextVal = Math.round(stockAfter * unitCost);
      const nextStatus = computeStockStatus_(stockAfter, part.reorderLevel, part.maxLevel);
      const nextRestocked = txnType === 'Restock (Purchase)' ? nowIso : part.lastRestockedAt;
      spSheet.getRange(spRowNum, 6, 1, 9).setValues([[
        stockAfter, part.reorderLevel, part.maxLevel, unitCost, nextVal, nextStatus,
        part.storageBin, part.supplier, nextRestocked
      ]]);

      getSparePartsTxnsSheet_().appendRow([
        txnId, nowIso, bDate, txnType, part.partId, part.partName, part.unit,
        qty, unitCost, totalCost, '', '', 'N/A',
        techOrSupplier, stockBefore, stockAfter, staffSession.fullName, staffSession.role, notes,
        'Completed', '', '', '', '', `${staffSession.fullName} (${staffSession.role})`, nowIso
      ]);

      logAudit_(staffSession.fullName, staffSession.role, 'SPARE_PART_TXN', `${txnId} [${txnType}]: ${qty} ${part.unit} of ${part.partName} (Stock: ${stockBefore} -> ${stockAfter})`);
      return jsonOut_({ status: 'success', txnId, approvalStatus: 'Completed', stockAfter, stockStatus: nextStatus });
    }

    // --- 7B7. INTERNAL CONTROL GATE: IC OFFICER 1 OR GICM APPROVES / REJECTS SPARE PART REQUEST ---
    if (action === 'approve_spare_part_request') {
      if (SPARE_PART_APPROVE_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Governance Control: Only Internal Control Officer 1, Group Internal Control Manager (GICM), or Super Admin can approve spare part requests.' });
      }
      const txnId = String(payload.txnId || '').trim();
      const decision = String(payload.decision || '').trim(); // 'Approved' | 'Rejected'
      if (decision !== 'Approved' && decision !== 'Rejected') {
        return jsonOut_({ status: 'error', message: 'Decision must be Approved or Rejected.' });
      }
      const txSheet = getSparePartsTxnsSheet_();
      const lr = txSheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Spare part request not found.' });
      const ids = txSheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === txnId) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: `Spare part request "${txnId}" not found.` });

      const tx = rowToSparePartTxn_(txSheet.getRange(targetRow, 1, 1, SPARE_PARTS_TXN_HEADERS.length).getValues()[0]);
      if (tx.txnType !== 'Issued to Repair (Replacement)') {
        return jsonOut_({ status: 'error', message: 'Only spare part replacement requests require Internal Control approval.' });
      }
      if (tx.approvalStatus !== 'Pending Internal Control') {
        return jsonOut_({ status: 'error', message: `Request ${tx.txnId} is already "${tx.approvalStatus}".` });
      }
      if (staffSession.role !== 'Admin' && tx.loggedBy.toLowerCase() === String(staffSession.fullName || '').toLowerCase()) {
        return jsonOut_({ status: 'error', message: 'Separation of duties: You cannot approve a spare part request you submitted yourself.' });
      }

      const icNotes = String(payload.notes || '').trim();
      if (decision === 'Rejected' && !icNotes) {
        return jsonOut_({ status: 'error', message: 'Please provide a reason when rejecting a spare part request.' });
      }

      // On Approval, verify Store Inventory still has enough stock
      if (decision === 'Approved') {
        const spSheet = getSparePartsSheet_();
        const spLr = spSheet.getLastRow();
        const spRows = spLr > 1 ? spSheet.getRange(2, 1, spLr - 1, SPARE_PARTS_HEADERS.length).getValues() : [];
        let part = null;
        for (let i = 0; i < spRows.length; i++) {
          if (String(spRows[i][0]) === tx.partId) { part = rowToSparePart_(spRows[i]); break; }
        }
        if (!part) return jsonOut_({ status: 'error', message: 'Linked spare part not found in Store Inventory.' });
        if (tx.quantity > part.currentStock) {
          return jsonOut_({ status: 'error', message: `Cannot approve: insufficient stock for ${part.partName}. Available: ${part.currentStock} ${part.unit}, Requested: ${tx.quantity}.` });
        }
      }

      const nowIso = new Date().toISOString();
      const roleLabel = staffSession.role === 'InternalControl' ? 'GICM' : (staffSession.role === 'InternalControlOfficer1' ? 'Internal Control Officer 1' : staffSession.role);
      const nextStatus = decision === 'Approved' ? 'Approved — Ready for Store Release' : 'Rejected';

      txSheet.getRange(targetRow, 20, 1, 5).setValues([[
        nextStatus,
        staffSession.fullName,
        roleLabel,
        nowIso,
        icNotes
      ]]);

      logAudit_(
        staffSession.fullName,
        staffSession.role,
        decision === 'Approved' ? 'SPARE_PART_IC_APPROVED' : 'SPARE_PART_IC_REJECTED',
        `${tx.txnId} (${tx.partName} x${tx.quantity} ${tx.unit}${tx.workOrderId ? ' / WO ' + tx.workOrderId : ''}) -> ${nextStatus}${icNotes ? ': ' + icNotes : ''}`
      );
      return jsonOut_({ status: 'success', txnId: tx.txnId, approvalStatus: nextStatus });
    }

    // --- 7B8. STORE OFFICER RELEASE GATE: RELEASE IC-APPROVED SPARE PART FROM STORE INVENTORY ---
    if (action === 'release_spare_part_txn') {
      if (SPARE_PART_RELEASE_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Store Officer (Storekeeper) or Super Admin can release approved spare parts from Store Inventory.' });
      }
      const txnId = String(payload.txnId || '').trim();
      const txSheet = getSparePartsTxnsSheet_();
      const lr = txSheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Spare part request not found.' });
      const ids = txSheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === txnId) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: `Spare part request "${txnId}" not found.` });

      const tx = rowToSparePartTxn_(txSheet.getRange(targetRow, 1, 1, SPARE_PARTS_TXN_HEADERS.length).getValues()[0]);
      if (tx.approvalStatus !== 'Approved — Ready for Store Release') {
        return jsonOut_({
          status: 'error',
          code: 'FORBIDDEN',
          message: `BLOCKED: Spare part request ${tx.txnId} is "${tx.approvalStatus}". Either Internal Control Officer 1 or GICM must approve this request before Store Officer can release the part.`
        });
      }

      // Deduct stock atomically from Spare_Parts_Inventory
      const spSheet = getSparePartsSheet_();
      const spLr = spSheet.getLastRow();
      const spRows = spLr > 1 ? spSheet.getRange(2, 1, spLr - 1, SPARE_PARTS_HEADERS.length).getValues() : [];
      let spRowNum = -1;
      let part = null;
      for (let i = 0; i < spRows.length; i++) {
        if (String(spRows[i][0]) === tx.partId) {
          spRowNum = i + 2;
          part = rowToSparePart_(spRows[i]);
          break;
        }
      }
      if (!part) return jsonOut_({ status: 'error', message: 'Spare part not found in Store Inventory.' });

      const stockBefore = part.currentStock;
      const stockAfter = stockBefore - tx.quantity;
      if (stockAfter < 0) {
        return jsonOut_({ status: 'error', message: `Insufficient spare part stock for ${part.partName}. Available: ${stockBefore} ${part.unit}, Requested: ${tx.quantity}.` });
      }

      const nowIso = new Date().toISOString();
      const effUnitCost = tx.unitCost > 0 ? tx.unitCost : part.unitCost;
      const nextVal = Math.round(stockAfter * effUnitCost);
      const nextStatus = computeStockStatus_(stockAfter, part.reorderLevel, part.maxLevel);
      spSheet.getRange(spRowNum, 6, 1, 9).setValues([[
        stockAfter, part.reorderLevel, part.maxLevel, effUnitCost, nextVal, nextStatus,
        part.storageBin, part.supplier, part.lastRestockedAt
      ]]);

      const oldPartReturned = String(payload.oldPartReturned || tx.oldPartReturned || 'Yes').trim();
      const releaseNote = String(payload.notes || '').trim();
      const mergedNotes = releaseNote ? (tx.notes ? `${tx.notes} | Store Release: ${releaseNote}` : `Store Release: ${releaseNote}`) : tx.notes;

      // Attach released part & cost to linked Maintenance Work Order
      if (tx.workOrderId) {
        const woSheet = getMaintWorkOrdersSheet_();
        const woLr = woSheet.getLastRow();
        if (woLr > 1) {
          const woIds = woSheet.getRange(2, 1, woLr - 1, 1).getValues();
          for (let i = 0; i < woIds.length; i++) {
            if (String(woIds[i][0]) === tx.workOrderId) {
              const wo = rowToMaintWorkOrder_(woSheet.getRange(i + 2, 1, 1, MAINT_WO_HEADERS.length).getValues()[0]);
              const nextParts = (wo.partsUsed || []).concat([{
                txnId: tx.txnId,
                partId: part.partId,
                partName: part.partName,
                unit: part.unit,
                qty: tx.quantity,
                unitCost: effUnitCost,
                totalCost: tx.totalCost,
                oldPartReturned,
                icApprovedBy: `${tx.icApprovedBy} (${tx.icApprovedRole})`,
                releasedBy: staffSession.fullName,
                date: nowIso.slice(0, 10),
              }]);
              const nextPartsCost = Math.round((wo.partsCost + tx.totalCost) * 100) / 100;
              const nextTotalCost = Math.round((wo.laborCost + nextPartsCost) * 100) / 100;
              woSheet.getRange(i + 2, 19, 1, 2).setValues([[nextPartsCost, nextTotalCost]]);
              woSheet.getRange(i + 2, 26).setValue(JSON.stringify(nextParts));
              break;
            }
          }
        }
      }

      const releaserLabel = `${staffSession.fullName} (${staffSession.role})`;
      txSheet.getRange(targetRow, 13).setValue(oldPartReturned);
      txSheet.getRange(targetRow, 15, 1, 2).setValues([[stockBefore, stockAfter]]);
      txSheet.getRange(targetRow, 19, 1, 2).setValues([[mergedNotes, 'Released']]);
      txSheet.getRange(targetRow, 25, 1, 2).setValues([[releaserLabel, nowIso]]);

      logAudit_(
        staffSession.fullName,
        staffSession.role,
        'SPARE_PART_RELEASED',
        `${tx.txnId}: Released ${tx.quantity} ${part.unit} of ${part.partName}${tx.workOrderId ? ' -> WO ' + tx.workOrderId : ''} (IC Approved by ${tx.icApprovedBy}; Stock: ${stockBefore} -> ${stockAfter})`
      );
      return jsonOut_({ status: 'success', txnId: tx.txnId, stockAfter, stockStatus: nextStatus });
    }

    // --- 7B9. CUSTOMER REGISTRATION DATABASE: REGISTER / UPDATE CUSTOMER (CUSTOMER SERVICE, SALES, ADMIN) ---
    if (action === 'save_customer_registration') {
      if (CUST_REG_CREATE_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Customer Service, Sales Unit, Dispatch, Marketers, or Admin can register customers.' });
      }
      const r = payload.record || {};
      const custType = String(r.customerType || '').trim();
      const regDate = String(r.registrationDate || '').trim().slice(0, 10);
      const bizName = String(r.businessName || '').trim();
      const ownerName = String(r.ownerName || '').trim();
      const phone = String(r.phone || '').trim();
      const bizAddr = String(r.businessAddress || '').trim();
      const stateName = String(r.state || '').trim();

      if (!custType || !regDate || !bizName || !ownerName || !phone || !bizAddr || !stateName) {
        return jsonOut_({ status: 'error', message: 'Please complete all required (*) fields: Customer Type, Registration Date, Business/Shop Name, Owner/Contact Person, Phone Number, Business Address, and State.' });
      }

      const sh = getCustomerRegisterSheet_();
      const lr = sh.getLastRow();
      const rows = lr > 1 ? sh.getRange(2, 1, lr - 1, CUSTOMER_REGISTER_HEADERS.length).getValues() : [];
      const existingCodes = rows.map(x => String(x[0] || ''));

      let custCode = String(r.customerCode || '').trim().toUpperCase();
      let targetRow = -1;
      let existing = null;
      if (custCode) {
        for (let i = 0; i < rows.length; i++) {
          if (String(rows[i][0]).trim().toUpperCase() === custCode) {
            targetRow = i + 2;
            existing = rowToCustomerRegister_(rows[i]);
            break;
          }
        }
      } else {
        custCode = nextCustomerRegisterCode_(custType, existingCodes);
      }

      const nowIso = new Date().toISOString();
      const yesNo = (v, defVal) => (String(v || '').trim().toLowerCase() === 'yes' ? 'Yes' : (String(v || '').trim().toLowerCase() === 'no' ? 'No' : (defVal || 'No')));
      const qtyOrd = Math.max(0, Number(r.estQtyPerOrder || 0));
      const ordWk = Math.max(0, Number(r.estOrdersPerWeek || 0));
      const expMonthlyVol = Math.round(qtyOrd * ordWk * 4);

      const docUrl = payload.docBase64
        ? saveCustomerDocToDrive_(payload.docBase64, payload.docMimeType, payload.docName, custCode)
        : (existing ? existing.docUrl : '');

      // Governance: Only Approvers (Admin/Accounts/MD_CEO/COO) can set Office Approval & Credit Facility;
      // CustomerService / Sales / Dispatch default new registrations to Pending / Not Approved.
      const canOfficeApprove = CUST_REG_APPROVE_ROLES.indexOf(staffSession.role) > -1;
      const approvalStatus = canOfficeApprove && r.approvalStatus ? String(r.approvalStatus).trim() : (existing ? existing.approvalStatus : 'Pending');
      const categoryApproved = canOfficeApprove && r.categoryApproved !== undefined ? String(r.categoryApproved).trim() : (existing ? existing.categoryApproved : '');
      const assignedSalesRep = String(r.assignedSalesRep !== undefined ? r.assignedSalesRep : (existing ? existing.assignedSalesRep : r.salesRep || '')).trim();
      const territoryRoute = String(r.territoryRoute !== undefined ? r.territoryRoute : (existing ? existing.territoryRoute : '')).trim();
      const creditFacility = canOfficeApprove && r.creditFacility ? String(r.creditFacility).trim() : (existing ? existing.creditFacility : 'Not Approved');
      const approvedCreditLimit = canOfficeApprove && r.approvedCreditLimit !== undefined ? Math.max(0, Number(r.approvedCreditLimit || 0)) : (existing ? existing.approvedCreditLimit : 0);
      const priceCategory = canOfficeApprove && r.priceCategory ? String(r.priceCategory).trim() : (existing ? existing.priceCategory : (custType === 'Distributor' ? 'Wholesale Tier 1' : 'Retail Standard'));
      const reviewedBy = canOfficeApprove && r.reviewedBy !== undefined ? String(r.reviewedBy).trim() : (existing ? existing.reviewedBy : '');
      const approvalDate = canOfficeApprove && r.approvalDate !== undefined ? String(r.approvalDate).trim().slice(0, 10) : (existing ? existing.approvalDate : '');
      const managementApproval = canOfficeApprove && r.managementApproval !== undefined ? String(r.managementApproval).trim() : (existing ? existing.managementApproval : '');

      let portalSynced = existing ? existing.portalSynced : false;
      let portalPin = '';
      const rowData = [
        custCode, regDate, custType, String(r.salesRep || '').trim(),
        bizName, ownerName, String(r.businessRegNo || '').trim(), phone,
        String(r.altPhone || '').trim(), String(r.email || '').trim(), bizAddr, String(r.townCommunity || '').trim(),
        String(r.lga || '').trim(), stateName, String(r.landmarkGps || '').trim(), r.yearsInBusiness !== '' && r.yearsInBusiness !== undefined ? Number(r.yearsInBusiness) : '',
        String(r.outletType || 'Shop').trim(), String(r.otherOutlet || '').trim(), Math.max(0, Number(r.estSales || 0)), String(r.mainProductsSold || '').trim(),
        Math.max(1, parseInt(r.numOutlets, 10) || 1), String(r.preferredDays || '').trim(), String(r.preferredOrderMethod || 'WhatsApp').trim(),
        yesNo(r.prodNormalLoaf, 'No'), yesNo(r.prodWheatLoaf, 'No'), yesNo(r.prodMixFruit, 'No'),
        yesNo(r.prodSmall, 'No'), yesNo(r.prodLarge, 'No'), yesNo(r.prodXtraLarge, 'No'),
        yesNo(r.prodMini, 'No'), yesNo(r.prodDelight, 'No'), yesNo(r.prodCrown, 'No'),
        qtyOrd, ordWk, expMonthlyVol, String(r.preferredPack || '').trim(),
        String(r.paymentMethod || 'Transfer').trim(), String(r.paymentTermsRequested || '').trim(),
        yesNo(r.deliveryRequired, 'Yes'), String(r.deliveryAddress || '').trim(),
        String(r.receiverName || '').trim(), String(r.receiverPhone || '').trim(),
        String(r.ref1Name || '').trim(), String(r.ref1Phone || '').trim(), String(r.ref1Business || '').trim(), String(r.ref1Address || '').trim(),
        String(r.ref2Name || '').trim(), String(r.ref2Phone || '').trim(), String(r.ref2Business || '').trim(), String(r.ref2Address || '').trim(),
        yesNo(r.docValidId, 'No'), yesNo(r.docBusinessReg, 'No'), yesNo(r.docProofAddress, 'No'), String(r.docOther || '').trim(),
        yesNo(r.declarationSigned, 'No'), String(r.signatoryName || '').trim(), String(r.declarationDate || '').trim().slice(0, 10), yesNo(r.businessStamp, 'No'),
        approvalStatus, categoryApproved, assignedSalesRep, territoryRoute,
        creditFacility, approvedCreditLimit, priceCategory, reviewedBy, approvalDate, managementApproval,
        docUrl, portalSynced ? 'TRUE' : 'FALSE',
        existing ? existing.loggedBy : staffSession.fullName,
        existing ? existing.loggedRole : staffSession.role,
        existing ? (existing.createdAt || nowIso) : nowIso,
        nowIso,
        existing ? existing.photoUrl : '',
      ];

      if (approvalStatus === 'Approved') {
        const regObj = rowToCustomerRegister_(rowData);
        const syncRes = syncRegisterCustomerToPortal_(regObj);
        portalSynced = true;
        rowData[69] = 'TRUE';
        portalPin = syncRes.plainPin || '';
      }

      if (targetRow > -1) {
        sh.getRange(targetRow, 1, 1, CUSTOMER_REGISTER_HEADERS.length).setValues([rowData]);
        logAudit_(staffSession.fullName, staffSession.role, 'CUSTOMER_REGISTER_UPDATED', `Updated ${custCode} (${bizName} — ${custType}, Status: ${approvalStatus})`);
      } else {
        sh.appendRow(rowData);
        logAudit_(staffSession.fullName, staffSession.role, 'CUSTOMER_REGISTERED', `Registered ${custCode}: ${bizName} (${custType}, ${stateName}, Status: ${approvalStatus})`);
      }

      return jsonOut_({
        status: 'success',
        customerCode: custCode,
        approvalStatus,
        expectedMonthlyVolume: expMonthlyVol,
        portalSynced,
        portalPin,
        docUrl,
      });
    }

    // --- 7B10. CUSTOMER REGISTRATION DATABASE: OFFICE APPROVAL, CREDIT LIMIT & PORTAL SYNC ---
    if (action === 'approve_customer_registration') {
      if (CUST_REG_APPROVE_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Admin, Accounts, MD/CEO, or COO can approve customer registrations and credit limits.' });
      }
      const custCode = String(payload.customerCode || '').trim().toUpperCase();
      if (!custCode) return jsonOut_({ status: 'error', message: 'Customer Code is required.' });
      const sh = getCustomerRegisterSheet_();
      const lr = sh.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Customer registration not found.' });
      const ids = sh.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]).trim().toUpperCase() === custCode) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: `Customer Code "${custCode}" not found.` });

      const cur = rowToCustomerRegister_(sh.getRange(targetRow, 1, 1, CUSTOMER_REGISTER_HEADERS.length).getValues()[0]);
      const nextStatus = ['Pending', 'Approved', 'Rejected'].indexOf(String(payload.approvalStatus || '')) > -1 ? String(payload.approvalStatus) : cur.approvalStatus;
      const catApproved = String(payload.categoryApproved || cur.categoryApproved || cur.customerType).trim();
      const assignedRep = String(payload.assignedSalesRep !== undefined ? payload.assignedSalesRep : cur.assignedSalesRep).trim();
      const territory = String(payload.territoryRoute !== undefined ? payload.territoryRoute : cur.territoryRoute).trim();
      const creditFac = ['Approved', 'Not Approved'].indexOf(String(payload.creditFacility || '')) > -1 ? String(payload.creditFacility) : cur.creditFacility;
      const creditLim = creditFac === 'Approved' ? Math.max(0, Number(payload.approvedCreditLimit !== undefined ? payload.approvedCreditLimit : cur.approvedCreditLimit)) : 0;
      const priceCat = String(payload.priceCategory || cur.priceCategory || 'Retail Standard').trim();
      const reviewedBy = String(payload.reviewedBy || cur.reviewedBy || `${staffSession.fullName} (${staffSession.role})`).trim();
      const nowIso = new Date().toISOString();
      const appDate = String(payload.approvalDate || (nextStatus === 'Approved' ? nowIso.slice(0, 10) : cur.approvalDate)).trim().slice(0, 10);
      const mgmtApp = String(payload.managementApproval || (nextStatus === 'Approved' ? `${staffSession.fullName} (${staffSession.role})` : cur.managementApproval)).trim();

      let portalSynced = cur.portalSynced;
      let portalPin = '';
      if (nextStatus === 'Approved' || nextStatus === 'Rejected') {
        const updatedObj = {
          ...cur,
          approvalStatus: nextStatus,
          categoryApproved: catApproved,
          assignedSalesRep: assignedRep,
          territoryRoute: territory,
          creditFacility: creditFac,
          approvedCreditLimit: creditLim,
          priceCategory: priceCat,
        };
        const syncRes = syncRegisterCustomerToPortal_(updatedObj);
        portalSynced = nextStatus === 'Approved';
        portalPin = syncRes.plainPin || '';
      }

      sh.getRange(targetRow, 59, 1, 10).setValues([[
        nextStatus, catApproved, assignedRep, territory, creditFac, creditLim, priceCat, reviewedBy, appDate, mgmtApp
      ]]);
      sh.getRange(targetRow, 70).setValue(portalSynced ? 'TRUE' : 'FALSE');
      sh.getRange(targetRow, 74).setValue(nowIso);

      logAudit_(staffSession.fullName, staffSession.role, nextStatus === 'Approved' ? 'CUSTOMER_REG_APPROVED' : 'CUSTOMER_REG_UPDATED', `${custCode} (${cur.businessName}) -> ${nextStatus} | Credit: ${creditFac} (NGN ${creditLim}) | Tier: ${priceCat}`);
      return jsonOut_({ status: 'success', customerCode: custCode, approvalStatus: nextStatus, portalSynced, portalPin });
    }


    // --- 7B11. REAL-LIFE CUSTOMER PHOTO CAPTURE (CUSTOMER SERVICE, SALES, ADMIN) ---
    if (action === 'save_customer_photo') {
      if (CUST_REG_CREATE_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Customer Service, Sales Unit, Dispatch, Marketers, or Admin can capture customer photos.' });
      }
      const photoBase64 = String(payload.photoBase64 || '').trim();
      if (!photoBase64) return jsonOut_({ status: 'error', message: 'No photo image data received. Please capture or upload a photo first.' });

      let custCode = String(payload.customerCode || '').trim().toUpperCase();
      let bizName = String(payload.businessName || '').trim();
      let ownerName = String(payload.ownerName || '').trim();
      let phone = String(payload.phone || '').trim();

      const regSh = getCustomerRegisterSheet_();
      const regLr = regSh.getLastRow();
      let regRowNum = -1;
      let regExisting = null;
      if (custCode && regLr > 1) {
        const regRows = regSh.getRange(2, 1, regLr - 1, CUSTOMER_REGISTER_HEADERS.length).getValues();
        for (let i = 0; i < regRows.length; i++) {
          if (String(regRows[i][0]).trim().toUpperCase() === custCode) {
            regRowNum = i + 2;
            regExisting = rowToCustomerRegister_(regRows[i]);
            break;
          }
        }
      }
      if (regExisting) {
        if (!bizName) bizName = regExisting.businessName;
        if (!ownerName) ownerName = regExisting.ownerName;
        if (!phone) phone = regExisting.phone;
      }
      if (!bizName && !ownerName) {
        return jsonOut_({ status: 'error', message: 'Select a registered customer or enter the Customer / Business Name.' });
      }

      const photoType = String(payload.photoType || 'Customer Portrait / Passport').trim();
      const locationTag = String(payload.locationTag || '').trim();
      const notes = String(payload.notes || '').trim();
      const nowIso = new Date().toISOString();
      const photoId = 'CPH-' + nowIso.slice(0, 10).replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);

      const saved = saveCustomerPhotoToDrive_(
        photoBase64,
        payload.photoMimeType || 'image/jpeg',
        payload.photoName || `${custCode || 'customer'}_${photoType.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.jpg`,
        photoId
      );

      const rowData = [
        photoId, nowIso, custCode, bizName, ownerName, phone, photoType,
        saved.viewUrl, saved.thumbUrl, locationTag,
        staffSession.fullName, staffSession.role, notes
      ];
      getCustomerPhotosSheet_().appendRow(rowData);

      // Sync primary portrait thumbnail onto Customer_Register if requested or if none set yet
      const setPrimary = payload.setAsPrimary !== false && (photoType === 'Customer Portrait / Passport' || (regExisting && !regExisting.photoUrl));
      if (regRowNum > -1 && (payload.setAsPrimary === true || setPrimary)) {
        regSh.getRange(regRowNum, 75).setValue(saved.thumbUrl || saved.viewUrl);
      }

      logAudit_(staffSession.fullName, staffSession.role, 'CUSTOMER_PHOTO_CAPTURED', `${photoId} [${photoType}] for ${custCode || 'Walk-In'} (${bizName || ownerName})`);
      return jsonOut_({
        status: 'success',
        photo: rowToCustomerPhoto_(rowData),
      });
    }

    // --- 7C. EXECUTIVE & INTERNAL CONTROL: CREATE CONTROL FINDING / MANAGEMENT DIRECTIVE ---
    if (action === 'create_control_flag') {
      if (['Admin', 'MD_CEO', 'COO', 'InternalControl', 'InternalControlOfficer1'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Group Internal Control Manager, MD/CEO, COO, or Admin can log control findings and executive directives.' });
      }
      const title = String(payload.title || '').trim();
      if (!title) return jsonOut_({ status: 'error', message: 'Finding / Directive title is required.' });
      const dept = String(payload.department || 'General Operations').trim();
      const severity = String(payload.severity || 'High').trim();
      const category = String(payload.category || 'Internal Control').trim();
      const refId = String(payload.refId || '').trim();
      const details = String(payload.details || '').trim();
      const assignedRole = String(payload.assignedRole || 'Dispatch').trim();
      const nowIso = new Date().toISOString();
      const flagId = 'ICF-' + nowIso.slice(0, 10).replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);

      getControlFlagsSheet_().appendRow([
        flagId, nowIso, dept, severity, category, refId, title, details,
        assignedRole, 'Open', staffSession.fullName, staffSession.role, '', '', ''
      ]);

      logAudit_(staffSession.fullName, staffSession.role, 'CONTROL_FLAG_RAISED', `${flagId} [${severity} / ${dept}]: ${title}${refId ? ' (Ref: ' + refId + ')' : ''}`);
      return jsonOut_({ status: 'success', flagId });
    }

    // --- 7D. EXECUTIVE & INTERNAL CONTROL: UPDATE / RESOLVE CONTROL FINDING ---
    if (action === 'update_control_flag') {
      if (['Admin', 'MD_CEO', 'COO', 'InternalControl', 'InternalControlOfficer1'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Group Internal Control Manager, MD/CEO, COO, or Admin can update control findings.' });
      }
      const flagId = String(payload.flagId || '').trim();
      const nextStatus = String(payload.status || '').trim(); // 'Open' | 'Under Investigation' | 'Resolved'
      if (['Open', 'Under Investigation', 'Resolved'].indexOf(nextStatus) === -1) {
        return jsonOut_({ status: 'error', message: 'Invalid status value.' });
      }
      const sheet = getControlFlagsSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Control finding not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === flagId) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Control Flag ID not found.' });

      const cur = rowToControlFlag_(sheet.getRange(targetRow, 1, 1, CONTROL_FLAG_HEADERS.length).getValues()[0]);
      const note = String(payload.resolutionNotes || '').trim();
      const mergedNote = note ? (cur.resolutionNotes ? `${cur.resolutionNotes} | ${staffSession.fullName}: ${note}` : `${staffSession.fullName}: ${note}`) : cur.resolutionNotes;
      const actorLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();

      sheet.getRange(targetRow, 10).setValue(nextStatus);
      sheet.getRange(targetRow, 13, 1, 3).setValues([[
        mergedNote,
        nextStatus === 'Resolved' ? actorLabel : cur.resolvedBy,
        nextStatus === 'Resolved' ? nowIso : cur.resolvedAt,
      ]]);

      logAudit_(staffSession.fullName, staffSession.role, nextStatus === 'Resolved' ? 'CONTROL_FLAG_RESOLVED' : 'CONTROL_FLAG_UPDATED', `${flagId} (${cur.department}) -> ${nextStatus}${note ? ': ' + note : ''}`);
      return jsonOut_({ status: 'success' });
    }

    // --- 7E. CUSTOMER SERVICE HUB: STAFF LOGS COMPLAINT FROM ANY CHANNEL & ASSIGNS TO CONCERNED STAFF ---
    if (action === 'create_ticket_staff') {
      const cName = String(payload.customerName || '').trim();
      const desc = String(payload.description || '').trim();
      if (!cName) return jsonOut_({ status: 'error', message: 'Customer / Complainant name is required.' });
      if (!desc) return jsonOut_({ status: 'error', message: 'Complaint description is required.' });
      const res = createUnifiedTicketRow_({
        channel: payload.channel || 'WhatsApp',
        category: payload.category || 'General Inquiry / Feedback',
        priority: payload.priority || 'Medium',
        customerName: cName,
        phone: payload.phone || '',
        email: payload.email || '',
        customerCode: payload.customerCode || '',
        orderRef: payload.orderRef || '',
        subject: payload.subject || '',
        description: desc,
        evidenceBase64: payload.evidenceBase64 || '',
        evidenceMimeType: payload.evidenceMimeType || '',
        evidenceName: payload.evidenceName || '',
        assignedRole: payload.assignedRole || '',
        assignedStaffId: payload.assignedStaffId || '',
        assignedStaffName: payload.assignedStaffName || '',
        loggedBy: staffSession.fullName,
        loggedRole: staffSession.role,
      });
      return jsonOut_({ status: 'success', ...res });
    }

    // --- 7F. CUSTOMER SERVICE HUB: ASSIGN / RESPOND / ESCALATE / RESOLVE / NOTIFY CUSTOMER ---
    if (action === 'update_ticket') {
      const ticketId = String(payload.ticketId || '').trim();
      if (!ticketId) return jsonOut_({ status: 'error', message: 'Ticket ID is required.' });
      const sheet = getTicketsSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Ticket not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === ticketId) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Ticket ID not found.' });

      const cur = rowToTicket_(sheet.getRange(targetRow, 1, 1, TICKET_HEADERS.length).getValues()[0]);
      const isHubMgr = ['Admin', 'CustomerService', 'MD_CEO', 'COO', 'InternalControl', 'InternalControlOfficer1'].indexOf(staffSession.role) > -1;
      const isAssignedUser = (cur.assignedStaffId && cur.assignedStaffId === staffSession.staffId) ||
        (cur.assignedRole && cur.assignedRole === staffSession.role) ||
        (cur.loggedBy && cur.loggedBy.toLowerCase() === staffSession.fullName.toLowerCase());
      if (!isHubMgr && !isAssignedUser) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'You can only update tickets assigned to you or your department.' });
      }

      const nowIso = new Date().toISOString();
      const nextPriority = payload.priority && ['Critical', 'High', 'Medium', 'Low'].indexOf(String(payload.priority)) > -1
        ? String(payload.priority)
        : cur.priority;
      let nextSlaDue = cur.slaDueAt;
      if (nextPriority !== cur.priority) {
        const baseMs = cur.createdAt ? new Date(cur.createdAt).getTime() : Date.now();
        nextSlaDue = computeSlaDueIso_(nextPriority, isNaN(baseMs) ? Date.now() : baseMs);
      }

      const nextAssignedRole = payload.assignedRole !== undefined && String(payload.assignedRole).trim()
        ? String(payload.assignedRole).trim()
        : cur.assignedRole;
      const nextAssignedStaffId = payload.assignedStaffId !== undefined ? String(payload.assignedStaffId || '').trim() : cur.assignedStaffId;
      let nextAssignedStaffName = payload.assignedStaffName !== undefined ? String(payload.assignedStaffName || '').trim() : cur.assignedStaffName;
      if (nextAssignedStaffId && !nextAssignedStaffName) {
        const stSheet = getStaffSheet_();
        const stLr = stSheet.getLastRow();
        if (stLr > 1) {
          const sRows = stSheet.getRange(2, 1, stLr - 1, 4).getValues();
          for (let i = 0; i < sRows.length; i++) {
            if (String(sRows[i][0]) === nextAssignedStaffId) { nextAssignedStaffName = String(sRows[i][1] || ''); break; }
          }
        }
      }

      const validStatuses = ['New', 'Assigned', 'In Progress', 'Awaiting Customer', 'Escalated', 'Resolved', 'Closed'];
      let nextStatus = payload.status && validStatuses.indexOf(String(payload.status)) > -1 ? String(payload.status) : cur.status;
      if (nextStatus === 'New' && nextAssignedStaffId && nextAssignedStaffId !== cur.assignedStaffId) {
        nextStatus = 'Assigned';
      }

      const resType = payload.resolutionType !== undefined ? String(payload.resolutionType || '').trim() : cur.resolutionType;
      const rootCause = payload.rootCause !== undefined ? String(payload.rootCause || '').trim() : cur.rootCause;
      const compAmt = payload.compensationAmt !== undefined && payload.compensationAmt !== ''
        ? Math.max(0, Number(payload.compensationAmt || 0))
        : cur.compensationAmt;
      const resNotes = payload.resolutionNotes !== undefined ? String(payload.resolutionNotes || '').trim() : cur.resolutionNotes;
      const csatVal = payload.csatRating !== undefined && payload.csatRating !== ''
        ? Math.max(1, Math.min(5, parseInt(payload.csatRating, 10) || 5))
        : cur.csatRating;

      const resolvedBy = (nextStatus === 'Resolved' || nextStatus === 'Closed') && !cur.resolvedBy
        ? `${staffSession.fullName} (${staffSession.role})`
        : cur.resolvedBy;
      const resolvedAt = (nextStatus === 'Resolved' || nextStatus === 'Closed') && !cur.resolvedAt
        ? nowIso
        : cur.resolvedAt;

      const comment = String(payload.comment || '').trim();
      const changes = [];
      if (nextAssignedRole !== cur.assignedRole || nextAssignedStaffId !== cur.assignedStaffId) {
        changes.push(`Assigned to ${nextAssignedStaffName || 'Unassigned'} (${nextAssignedRole})`);
      }
      if (nextStatus !== cur.status) changes.push(`Status: ${cur.status} -> ${nextStatus}`);
      if (nextPriority !== cur.priority) changes.push(`Priority: ${cur.priority} -> ${nextPriority}`);
      if (resType && resType !== cur.resolutionType) changes.push(`Resolution: ${resType}`);
      if (compAmt > 0 && compAmt !== cur.compensationAmt) changes.push(`Compensation: NGN ${compAmt}`);

      let emailSent = false;
      let smsSent = false;
      let nextNotifiedAt = cur.lastNotifiedAt;
      let nextNotifiedVia = cur.lastNotifiedVia;
      const notifyVia = String(payload.notifyVia || '').trim();
      const notifyMsg = String(payload.notifyMessage || '').trim();

      const updatedTicketSnapshot = {
        ...cur,
        status: nextStatus,
        resolutionNotes: resNotes,
      };
      if (payload.sendAutoEmail && cur.email) {
        emailSent = sendTicketUpdateEmail_(updatedTicketSnapshot, notifyMsg);
      }
      if (payload.sendAutoSms && cur.phone && notifyMsg) {
        smsSent = sendTermiiSms_(cur.phone, notifyMsg);
      }
      if (notifyVia || emailSent || smsSent) {
        const chs = [];
        if (notifyVia) chs.push(notifyVia);
        if (emailSent && chs.indexOf('Auto-Email') === -1) chs.push('Auto-Email');
        if (smsSent && chs.indexOf('Auto-SMS') === -1) chs.push('Auto-SMS');
        nextNotifiedAt = nowIso;
        nextNotifiedVia = chs.join(' + ');
        changes.push(`Customer notified via ${nextNotifiedVia}`);
      }

      // If escalated with flagControl=true, also create a formal finding in Executive_Control_Flags
      let controlFlagId = '';
      if (nextStatus === 'Escalated' && payload.escalateToControl) {
        controlFlagId = 'ICF-' + nowIso.slice(0, 10).replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);
        getControlFlagsSheet_().appendRow([
          controlFlagId, nowIso, 'Customer Service & Complaints', nextPriority === 'Critical' ? 'Critical' : 'High',
          'Customer Complaint Escalation', cur.ticketId,
          `Escalated Complaint: ${cur.subject}`,
          `Customer: ${cur.customerName} (${cur.phone}) | Channel: ${cur.channel} | Assigned: ${nextAssignedStaffName || nextAssignedRole}. ${comment || cur.description}`,
          nextAssignedRole, 'Open', staffSession.fullName, staffSession.role, '', '', ''
        ]);
        changes.push(`Escalated to Internal Control (${controlFlagId})`);
      }

      const nextActivity = (cur.activity || []).slice();
      if (comment || changes.length > 0) {
        nextActivity.push({
          at: nowIso,
          actor: staffSession.fullName,
          role: staffSession.role,
          type: nextStatus === 'Escalated' ? 'ESCALATED' : (nextStatus === 'Resolved' || nextStatus === 'Closed' ? 'RESOLVED' : 'UPDATE'),
          note: [changes.join(' • '), comment].filter(Boolean).join(' — '),
        });
      }

      sheet.getRange(targetRow, 5, 1, 2).setValues([[nextPriority, nextSlaDue]]);
      sheet.getRange(targetRow, 15, 1, 4).setValues([[nextAssignedRole, nextAssignedStaffId, nextAssignedStaffName, nextStatus]]);
      sheet.getRange(targetRow, 21, 1, 10).setValues([[
        resType, rootCause, compAmt, resNotes, resolvedBy, resolvedAt,
        nextNotifiedAt, nextNotifiedVia, csatVal, JSON.stringify(nextActivity)
      ]]);

      logAudit_(staffSession.fullName, staffSession.role, nextStatus === 'Escalated' ? 'TICKET_ESCALATED' : 'TICKET_UPDATED', `${cur.ticketId}: ${changes.join('; ') || comment || 'Updated'}`);
      return jsonOut_({ status: 'success', emailSent, smsSent, controlFlagId });
    }

    // --- 7G. STAFF ASSISTED ORDERING: PLACE ORDER ON BEHALF OF CUSTOMER ---
    if (action === 'create_order_on_behalf') {
      if (STAFF_ORDER_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only authorized customer-facing staff (Admin, Sales Unit, Dispatch, Customer Service, Accounts, or Marketer) can place orders on behalf of customers.' });
      }

      const liveProducts = readProductsList_();
      const priceMap = {};
      liveProducts.forEach(p => { priceMap[p.id] = p; });

      const verifiedItems = [];
      let totalUnits = 0;
      let totalAmount = 0;
      (payload.items || []).forEach(it => {
        const prod = priceMap[it.id];
        const qty = Math.max(0, parseInt(it.qty, 10) || 0);
        if (prod && prod.active && qty > 0) {
          verifiedItems.push({ id: prod.id, name: prod.name, price: prod.price, qty });
          totalUnits += qty;
          totalAmount += qty * prod.price;
        }
      });
      if (verifiedItems.length === 0) {
        return jsonOut_({ status: 'error', message: 'Select at least one active bread product with quantity > 0.' });
      }

      const custCode = String(payload.customerCode || '').trim();
      let custName = String(payload.customerName || '').trim();
      let custPhone = String(payload.phone || '').trim();
      let custEmail = String(payload.email || '').trim();
      let custRec = null;

      if (custCode) {
        const cSheet = getCustomersSheet_();
        const cLr = cSheet.getLastRow();
        if (cLr > 1) {
          const cRows = cSheet.getRange(2, 1, cLr - 1, CUSTOMER_HEADERS.length).getValues();
          for (let i = 0; i < cRows.length; i++) {
            if (String(cRows[i][0]).trim().toLowerCase() === custCode.toLowerCase()) {
              custRec = rowToCustomerInternal_(cRows[i]);
              break;
            }
          }
        }
        if (!custRec) return jsonOut_({ status: 'error', message: `Customer code "${custCode}" not found.` });
        if (custRec.status !== 'Approved') {
          return jsonOut_({ status: 'error', message: `Customer ${custRec.customerName} (${custRec.customerCode}) is "${custRec.status}" and cannot receive orders.` });
        }
        if (!custName) custName = custRec.customerName;
        if (!custPhone) custPhone = custRec.phone;
        if (!custEmail) custEmail = custRec.email;
      }

      if (!custName || !custPhone) {
        return jsonOut_({ status: 'error', message: 'Customer Name and Phone / WhatsApp number are required.' });
      }

      const validPayTypes = ['Bank Transfer', 'Cash / POS at Counter', 'Pay at Pickup', 'Credit Purchase'];
      const paymentType = validPayTypes.indexOf(String(payload.paymentType || '')) > -1
        ? String(payload.paymentType)
        : 'Bank Transfer';
      const isCredit = paymentType === 'Credit Purchase';
      const isPayLater = paymentType === 'Pay at Pickup';
      const canInstantVerify = ['Admin', 'Accounts'].indexOf(staffSession.role) > -1;
      const instantVerify = canInstantVerify && Boolean(payload.instantVerify) && !isPayLater;

      let creditDueDate = '';
      let creditApprovalStatus = 'N/A';
      let creditApprovedBy = '';
      let orderStatus = 'Pending Verification';
      let amountPaid = 0;
      let balanceDue = 0;
      let creditPaymentStatus = 'Paid';

      const staffActorLabel = `${staffSession.fullName} (${staffSession.role})`;
      const orderId = String(payload.orderId || '').trim() || ('FC-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900));
      const pickupDate = String(payload.pickupDate || new Date().toISOString().slice(0, 10)).trim();
      const pickupTime = String(payload.pickupTime || '10:00 AM').trim();
      const orderChannel = String(payload.orderChannel || 'Phone Call').trim();
      const orderSource = `Staff Assisted (${orderChannel})`;

      if (isCredit) {
        if (!custRec) {
          return jsonOut_({ status: 'error', message: 'Credit Purchase is only available for Registered Wholesale Customers with an approved Credit Limit.' });
        }
        if (!custRec.creditEnabled || !(custRec.creditLimit > 0)) {
          return jsonOut_({ status: 'error', message: `${custRec.customerName} is not enabled for Credit Purchases. Enable Credit Limit under Admin → Customer Access first.` });
        }
        const sum = syncCustomerCreditUsedCell_(custRec.customerCode);
        if (sum.overdueCount > 0) {
          return jsonOut_({ status: 'error', message: `BLOCKED: ${custRec.customerName} has ${sum.overdueCount} overdue unpaid credit invoice(s) totaling NGN ${sum.overdueAmount.toLocaleString()}. Settle overdue balance first.` });
        }
        const avail = Math.max(0, custRec.creditLimit - sum.creditUsed);
        if (totalAmount > avail) {
          return jsonOut_({ status: 'error', message: `Order total (NGN ${totalAmount.toLocaleString()}) exceeds ${custRec.customerName}'s Available Credit Limit (NGN ${avail.toLocaleString()} of NGN ${custRec.creditLimit.toLocaleString()}).` });
        }
        creditDueDate = String(payload.creditDueDate || addDaysIso_(pickupDate, custRec.creditTermsDays)).trim();
        amountPaid = 0;
        balanceDue = totalAmount;
        creditPaymentStatus = 'Unpaid';
        if (instantVerify) {
          creditApprovalStatus = 'Credit Approved';
          creditApprovedBy = staffActorLabel;
          orderStatus = 'Payment Verified';
        } else {
          creditApprovalStatus = 'Pending Credit Approval';
          orderStatus = 'Pending Verification';
        }
      } else if (isPayLater) {
        orderStatus = 'Pending Verification';
        amountPaid = 0;
        balanceDue = totalAmount;
        creditPaymentStatus = 'Pay at Pickup';
      } else {
        // Bank Transfer or Cash / POS at Counter
        amountPaid = totalAmount;
        balanceDue = 0;
        creditPaymentStatus = 'Paid';
        orderStatus = instantVerify ? 'Payment Verified' : 'Pending Verification';
      }

      const receiptUrl = payload.receiptBase64
        ? saveReceiptToDrive_(payload.receiptBase64, payload.receiptMimeType, payload.receiptName, orderId)
        : '';
      const itemsSummary = verifiedItems.map(i => `${i.name} x${i.qty}`).join('; ');
      const notifyChannels = Array.isArray(payload.notifyChannels) && payload.notifyChannels.length > 0
        ? payload.notifyChannels
        : ['WhatsApp'];
      const paymentRef = String(payload.paymentRef || (isCredit ? `Credit (Due ${creditDueDate})` : (isPayLater ? 'Pay at Pickup' : ''))).trim();

      getOrdersSheet_().appendRow([
        orderId,
        new Date().toISOString(),
        custName,
        custPhone,
        custEmail,
        pickupDate,
        pickupTime,
        notifyChannels.join(', '),
        itemsSummary,
        totalUnits,
        totalAmount,
        paymentRef,
        receiptUrl,
        orderStatus,
        '',
        '',
        String(payload.notes || '').trim(),
        JSON.stringify(verifiedItems),
        custRec ? custRec.customerCode : '',
        paymentType,
        creditDueDate,
        creditApprovalStatus,
        creditApprovedBy,
        amountPaid,
        balanceDue,
        creditPaymentStatus,
        orderSource,
        staffActorLabel,
        staffSession.role,
      ]);

      if (isCredit && custRec) {
        syncCustomerCreditUsedCell_(custRec.customerCode);
      }

      // If Accounts/Admin verified immediately, auto-post to General Ledger
      if (instantVerify && totalAmount > 0) {
        if (isCredit) {
          safeAutoPostGl_({
            entryDate: pickupDate.slice(0, 10) || new Date().toISOString().slice(0, 10),
            sourceModule: 'Credit_Orders',
            sourceRefId: orderId,
            description: `Staff Assisted Credit Order — ${custName} (${totalUnits} loaves)`,
            postedBy: staffSession.fullName,
            postedRole: staffSession.role,
            lines: [
              { accountCode: '1110', debit: totalAmount, credit: 0, memo: `Credit Approved (${custRec.customerCode}) Due ${creditDueDate}` },
              { accountCode: '4010', debit: 0, credit: totalAmount, memo: orderId },
            ],
          });
        } else {
          const cashAcct = paymentMethodToCashAccount_(paymentType);
          safeAutoPostGl_({
            entryDate: pickupDate.slice(0, 10) || new Date().toISOString().slice(0, 10),
            sourceModule: 'Orders',
            sourceRefId: orderId,
            description: `Staff Assisted Order — ${custName} (${totalUnits} loaves)`,
            postedBy: staffSession.fullName,
            postedRole: staffSession.role,
            lines: [
              { accountCode: cashAcct, debit: totalAmount, credit: 0, memo: `${paymentType} ${paymentRef}`.trim() },
              { accountCode: '4010', debit: 0, credit: totalAmount, memo: orderId },
            ],
          });
        }
      }

      logAudit_(
        staffSession.fullName,
        staffSession.role,
        'STAFF_ORDER_ON_BEHALF',
        `${orderId} [${orderSource} / ${paymentType}] for ${custName}${custRec ? ' (' + custRec.customerCode + ')' : ' (Walk-In)'}: ${totalUnits} loaves (NGN ${totalAmount}) -> ${orderStatus}`
      );

      return jsonOut_({
        status: 'success',
        orderId,
        customerCode: custRec ? custRec.customerCode : '',
        customerName: custName,
        phone: custPhone,
        email: custEmail,
        pickupDate,
        pickupTime,
        notifyChannels,
        receiptUrl,
        totalUnits,
        totalAmount,
        items: verifiedItems,
        paymentType,
        creditDueDate,
        creditApprovalStatus,
        statusLabel: orderStatus,
        orderSource,
        placedByStaff: staffActorLabel,
      });
    }

    // --- 7H. CASHIER COUNTER MODULE: COLLECT ORDER PAYMENT IN ANY FORM (SINGLE OR SPLIT) ---
    if (action === 'collect_cashier_payment') {
      if (CASHIER_COLLECT_ROLES.indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Cashier, Accounts, or Super Admin can collect customer order payments at the counter.' });
      }
      const orderId = String(payload.orderId || '').trim();
      if (!orderId) return jsonOut_({ status: 'error', message: 'Order ID is required.' });

      const oSheet = getOrdersSheet_();
      const oLr = oSheet.getLastRow();
      if (oLr <= 1) return jsonOut_({ status: 'error', message: 'Order not found.' });
      const ids = oSheet.getRange(2, 1, oLr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === orderId) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: `Order ID "${orderId}" not found.` });

      const ord = rowToOrder_(oSheet.getRange(targetRow, 1, 1, ORDER_HEADERS.length).getValues()[0]);
      if (ord.status === 'Credit Rejected' || ord.creditApprovalStatus === 'Credit Rejected') {
        return jsonOut_({ status: 'error', message: `Order ${ord.orderId} was rejected and cannot accept payments.` });
      }

      const isCredit = ord.paymentType === 'Credit Purchase';
      const isCounterPay = ord.paymentType === 'Pay at Counter' || ord.paymentType === 'Pay at Pickup';
      if (isCredit && ord.creditApprovalStatus === 'Pending Credit Approval') {
        return jsonOut_({ status: 'error', message: `Credit Order ${ord.orderId} must be approved by Accounts before collecting credit repayments, or switch it to counter payment.` });
      }

      // Compute authoritative already-paid & remaining balance
      const cshSummary = getCashierPaidSummaryByOrder_();
      const cshRecCount = cshSummary[ord.orderId] ? cshSummary[ord.orderId].count : 0;
      let prevPaid = ord.amountPaid;
      let remBalance = ord.balanceDue;
      if (!isCredit && !isCounterPay && ord.status === 'Pending Verification' && cshRecCount === 0) {
        prevPaid = 0;
        remBalance = ord.totalAmount;
      }

      if (remBalance <= 0.009) {
        return jsonOut_({ status: 'error', message: `Order ${ord.orderId} is already fully paid (Balance: NGN 0).` });
      }

      // Validate payment legs (supports single method or multi-method Split Payment)
      const validMethods = ['Cash', 'POS Terminal (Card)', 'Bank Transfer', 'Mobile Money / USSD', 'Cheque'];
      const rawLegs = Array.isArray(payload.legs) ? payload.legs : [];
      const cleanedLegs = [];
      let totalPayNow = 0;
      let cashLegTotal = 0;

      for (let i = 0; i < rawLegs.length; i++) {
        const lg = rawLegs[i];
        const amt = Math.round(Number(lg.amount || 0) * 100) / 100;
        if (!(amt > 0)) continue;
        const mth = validMethods.indexOf(String(lg.method || '').trim()) > -1
          ? String(lg.method).trim()
          : 'Cash';
        const acctCode = paymentMethodToCashAccount_(mth);
        const ref = String(lg.ref || '').trim();
        totalPayNow = Math.round((totalPayNow + amt) * 100) / 100;
        if (mth === 'Cash') cashLegTotal = Math.round((cashLegTotal + amt) * 100) / 100;
        cleanedLegs.push({ method: mth, amount: amt, ref: ref, accountCode: acctCode });
      }

      if (cleanedLegs.length === 0 || !(totalPayNow > 0)) {
        return jsonOut_({ status: 'error', message: 'Enter a valid payment amount greater than zero.' });
      }
      if (totalPayNow > remBalance + 0.01) {
        return jsonOut_({ status: 'error', message: `Payment total (NGN ${totalPayNow.toLocaleString()}) exceeds remaining balance due (NGN ${remBalance.toLocaleString()}).` });
      }

      let cashTendered = 0;
      let changeGiven = 0;
      if (cashLegTotal > 0) {
        cashTendered = payload.cashTendered !== undefined && payload.cashTendered !== ''
          ? Math.round(Number(payload.cashTendered) * 100) / 100
          : cashLegTotal;
        if (cashTendered < cashLegTotal - 0.01) {
          return jsonOut_({ status: 'error', message: `Cash tendered (NGN ${cashTendered.toLocaleString()}) is less than the Cash payment leg (NGN ${cashLegTotal.toLocaleString()}).` });
        }
        changeGiven = Math.max(0, Math.round((cashTendered - cashLegTotal) * 100) / 100);
      }

      const nowIso = new Date().toISOString();
      const payDate = String(payload.paymentDate || nowIso.slice(0, 10)).trim().slice(0, 10);
      const counterShift = String(payload.counterShift || 'Morning Shift').trim();
      const notes = String(payload.notes || '').trim();
      const receiptId = 'CSH-' + payDate.replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);

      const proofUrl = payload.receiptBase64
        ? saveReceiptToDrive_(payload.receiptBase64, payload.receiptMimeType, payload.receiptName, receiptId)
        : '';

      const paymentSummary = cleanedLegs.length === 1
        ? cleanedLegs[0].method
        : ('Split: ' + cleanedLegs.map(l => `${l.method} (NGN ${l.amount.toLocaleString()})`).join(' + '));
      const combinedRefs = cleanedLegs.map(l => l.ref).filter(Boolean).join(' / ') || String(payload.paymentRef || '').trim();

      const nextPaid = Math.round((prevPaid + totalPayNow) * 100) / 100;
      const nextBal = Math.max(0, Math.round((ord.totalAmount - nextPaid) * 100) / 100);
      const isFullyPaid = nextBal <= 0.009;
      const nextPayStatus = isCredit
        ? (isFullyPaid ? 'Settled' : 'Partially Paid')
        : (isFullyPaid ? 'Paid at Counter' : 'Partially Paid');
      const nextOrderStatus = (!isCredit && isFullyPaid && ord.status === 'Pending Verification')
        ? 'Payment Verified'
        : ord.status;

      // Auto-post balanced Double-Entry GL Journal (split Debit legs -> Cr 4010 Sales or Cr 1110 AR for Credit orders)
      const glLines = cleanedLegs.map(lg => ({
        accountCode: lg.accountCode,
        debit: lg.amount,
        credit: 0,
        memo: `${lg.method}${lg.ref ? ' ' + lg.ref : ''}`.trim(),
      }));
      glLines.push({
        accountCode: isCredit ? '1110' : '4010',
        debit: 0,
        credit: totalPayNow,
        memo: `${ord.orderId} (${receiptId})`,
      });

      const glRes = safeAutoPostGl_({
        entryDate: payDate,
        sourceModule: 'Cashier_Payment',
        sourceRefId: receiptId,
        description: `Cashier Counter Payment (${ord.orderId}) — ${ord.customerName}`,
        postedBy: staffSession.fullName,
        postedRole: staffSession.role,
        notes: paymentSummary,
        lines: glLines,
      });
      const glEntryId = glRes && glRes.entryId ? glRes.entryId : '';

      // 1. Append to Cashier_Payments ledger
      getCashierPaymentsSheet_().appendRow([
        receiptId,
        nowIso,
        payDate,
        ord.orderId,
        ord.customerCode,
        ord.customerName,
        ord.phone,
        ord.totalAmount,
        totalPayNow,
        paymentSummary,
        cashTendered,
        changeGiven,
        combinedRefs,
        proofUrl,
        counterShift,
        staffSession.fullName,
        staffSession.role,
        'Posted',
        glEntryId,
        notes,
        JSON.stringify(cleanedLegs),
      ]);

      // 2. Update Orders row with live payment totals & auto-verify if fully paid
      if (combinedRefs) {
        const mergedRef = ord.paymentRef && ord.paymentRef.indexOf('Pay at') === -1
          ? `${ord.paymentRef} | ${receiptId}: ${combinedRefs}`
          : `${receiptId}: ${combinedRefs}`;
        oSheet.getRange(targetRow, 12).setValue(mergedRef);
      } else if (!ord.paymentRef || ord.paymentRef.indexOf('Pay at') > -1) {
        oSheet.getRange(targetRow, 12).setValue(`${receiptId} (${paymentSummary})`);
      }
      if (proofUrl && !ord.receiptUrl) {
        oSheet.getRange(targetRow, 13).setValue(proofUrl);
      }
      oSheet.getRange(targetRow, 14).setValue(nextOrderStatus);
      if (!isCredit) {
        const nextOrderPayType = cleanedLegs.length > 1 ? 'Split Payment (Counter)' : cleanedLegs[0].method;
        oSheet.getRange(targetRow, 20).setValue(nextOrderPayType);
      }
      oSheet.getRange(targetRow, 24, 1, 3).setValues([[nextPaid, nextBal, nextPayStatus]]);

      if (isCredit && ord.customerCode) {
        syncCustomerCreditUsedCell_(ord.customerCode);
      }

      logAudit_(
        staffSession.fullName,
        staffSession.role,
        'CASHIER_PAYMENT_COLLECTED',
        `${receiptId} for ${ord.orderId} (${ord.customerName}): Paid NGN ${totalPayNow} [${paymentSummary}] -> Bal NGN ${nextBal} (${nextOrderStatus})`
      );

      return jsonOut_({
        status: 'success',
        receipt: {
          receiptId,
          createdAt: nowIso,
          paymentDate: payDate,
          orderId: ord.orderId,
          customerCode: ord.customerCode,
          customerName: ord.customerName,
          phone: ord.phone,
          email: ord.email,
          pickupDate: ord.pickupDate,
          pickupTime: ord.pickupTime,
          items: ord.items,
          itemsSummary: ord.itemsSummary,
          totalUnits: ord.totalUnits,
          orderTotal: ord.totalAmount,
          amountPaidNow: totalPayNow,
          totalPaidToDate: nextPaid,
          balanceDue: nextBal,
          orderStatus: nextOrderStatus,
          paymentStatus: nextPayStatus,
          paymentSummary,
          splitLegs: cleanedLegs,
          cashTendered,
          changeGiven,
          paymentRef: combinedRefs,
          receiptUrl: proofUrl,
          counterShift,
          cashierName: staffSession.fullName,
          cashierRole: staffSession.role,
          glEntryId,
          notes,
        },
      });
    }

    // --- 7I. CASHIER COUNTER MODULE: VOID ERRONEOUS RECEIPT (ADMIN / ACCOUNTS ONLY — AUDIT-SAFE) ---
    if (action === 'void_cashier_payment') {
      if (['Admin', 'Accounts'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Internal Control: Only Accounts or Super Admin can void a posted Cashier receipt.' });
      }
      const receiptId = String(payload.receiptId || '').trim();
      const reason = String(payload.reason || '').trim();
      if (!receiptId || !reason) return jsonOut_({ status: 'error', message: 'Receipt ID and void reason are required.' });

      const cshSheet = getCashierPaymentsSheet_();
      const cshLr = cshSheet.getLastRow();
      if (cshLr <= 1) return jsonOut_({ status: 'error', message: 'Receipt not found.' });
      const ids = cshSheet.getRange(2, 1, cshLr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === receiptId) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: `Receipt ID "${receiptId}" not found.` });

      const rec = rowToCashierPayment_(cshSheet.getRange(targetRow, 1, 1, CASHIER_PAYMENT_HEADERS.length).getValues()[0]);
      if (rec.status === 'Voided') {
        return jsonOut_({ status: 'error', message: `Receipt ${rec.receiptId} is already Voided.` });
      }

      // Mark voided in Cashier_Payments
      const voidNote = rec.notes ? `${rec.notes} | VOIDED by ${staffSession.fullName}: ${reason}` : `VOIDED by ${staffSession.fullName}: ${reason}`;
      cshSheet.getRange(targetRow, 18).setValue('Voided');
      cshSheet.getRange(targetRow, 20).setValue(voidNote);

      // Reverse GL entry if posted
      if (rec.glEntryId) {
        const jSheet = getGlJournalSheet_();
        const jLr = jSheet.getLastRow();
        if (jLr > 1) {
          const jIds = jSheet.getRange(2, 1, jLr - 1, 1).getValues();
          for (let i = 0; i < jIds.length; i++) {
            if (String(jIds[i][0]) === rec.glEntryId) {
              const origJe = rowToGlJournal_(jSheet.getRange(i + 2, 1, 1, GL_JOURNAL_HEADERS.length).getValues()[0]);
              if (origJe.status !== 'Reversed') {
                const revLines = (origJe.lines || []).map(ln => ({
                  accountCode: ln.accountCode,
                  debit: ln.credit,
                  credit: ln.debit,
                  memo: `Void Cashier Receipt ${rec.receiptId}`,
                }));
                const revRes = safeAutoPostGl_({
                  entryDate: new Date().toISOString().slice(0, 10),
                  sourceModule: 'Reversal',
                  sourceRefId: origJe.entryId,
                  description: `VOID CASHIER RECEIPT ${rec.receiptId} (${rec.orderId})`,
                  notes: reason,
                  postedBy: staffSession.fullName,
                  postedRole: staffSession.role,
                  lines: revLines,
                });
                jSheet.getRange(i + 2, 9).setValue('Reversed');
                jSheet.getRange(i + 2, 12).setValue(`Voided via ${revRes.entryId || 'reversal'}: ${reason}`);
              }
              break;
            }
          }
        }
      }

      // Recalculate Orders balance & status
      const oSheet = getOrdersSheet_();
      const oLr = oSheet.getLastRow();
      if (oLr > 1) {
        const oIds = oSheet.getRange(2, 1, oLr - 1, 1).getValues();
        for (let i = 0; i < oIds.length; i++) {
          if (String(oIds[i][0]) === rec.orderId) {
            const ord = rowToOrder_(oSheet.getRange(i + 2, 1, 1, ORDER_HEADERS.length).getValues()[0]);
            const nextPaid = Math.max(0, Math.round((ord.amountPaid - rec.amountPaidNow) * 100) / 100);
            const nextBal = Math.max(0, Math.round((ord.totalAmount - nextPaid) * 100) / 100);
            const isCredit = ord.paymentType === 'Credit Purchase';
            const nextPaySt = nextBal <= 0.009
              ? (isCredit ? 'Settled' : 'Paid at Counter')
              : (nextPaid > 0 ? 'Partially Paid' : (isCredit ? 'Unpaid' : 'Awaiting Counter Payment'));
            const nextOrdSt = (!isCredit && nextBal > 0.009 && ord.status === 'Payment Verified')
              ? 'Pending Verification'
              : ord.status;
            oSheet.getRange(i + 2, 14).setValue(nextOrdSt);
            oSheet.getRange(i + 2, 24, 1, 3).setValues([[nextPaid, nextBal, nextPaySt]]);
            if (isCredit && ord.customerCode) syncCustomerCreditUsedCell_(ord.customerCode);
            break;
          }
        }
      }

      logAudit_(staffSession.fullName, staffSession.role, 'CASHIER_PAYMENT_VOIDED', `Voided ${rec.receiptId} (${rec.orderId}, NGN ${rec.amountPaidNow}): ${reason}`);
      return jsonOut_({ status: 'success' });
    }

    // --- 8. UPDATE ORDER STATUS ---
    if (action === 'update_status') {
      const nextStatus = String(payload.status || '');
      if (staffSession.role === 'Accounts' && ['Pending Verification', 'Payment Verified'].indexOf(nextStatus) === -1) {
        return jsonOut_({ status: 'error', message: 'Accounts role can only verify payments.' });
      }
      if (staffSession.role === 'Dispatch' && ['Payment Verified', 'Packing / Baking', 'Ready for Pickup', 'Picked Up'].indexOf(nextStatus) === -1) {
        return jsonOut_({ status: 'error', message: 'Dispatch role cannot revert payment verification.' });
      }

      const sheet = getOrdersSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'No orders found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.orderId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Order ID not found.' });

      const preOrder = rowToOrder_(sheet.getRange(targetRow, 1, 1, ORDER_HEADERS.length).getValues()[0]);
      if (preOrder.paymentType === 'Credit Purchase' && preOrder.creditApprovalStatus !== 'Credit Approved' && nextStatus !== 'Pending Verification') {
        return jsonOut_({ status: 'error', message: `BLOCKED: Credit Purchase order ${preOrder.orderId} must first be approved by Accounts/Admin via "Approve Credit" before dispatch.` });
      }

      sheet.getRange(targetRow, 14).setValue(nextStatus);
      if (payload.notifiedAt) sheet.getRange(targetRow, 15).setValue(payload.notifiedAt);
      if (payload.notifyVia) sheet.getRange(targetRow, 16).setValue(payload.notifyVia);

      const order = rowToOrder_(sheet.getRange(targetRow, 1, 1, ORDER_HEADERS.length).getValues()[0]);
      let emailSent = false;
      let smsSent = false;
      if (payload.sendAutoEmail && order.email) emailSent = sendReadyEmail_(order, payload.notifyMessage);
      if (payload.sendAutoSms && order.phone) smsSent = sendTermiiSms_(order.phone, payload.notifyMessage);

      const cshMapCheck = getCashierPaidSummaryByOrder_();
      const hasCashierPaid = Boolean(cshMapCheck[order.orderId] && cshMapCheck[order.orderId].totalPaid > 0);
      if (nextStatus === 'Payment Verified' && order.paymentType !== 'Credit Purchase' && !hasCashierPaid && order.totalAmount > 0) {
        const cashAcct = paymentMethodToCashAccount_(order.paymentType);
        safeAutoPostGl_({
          entryDate: (order.pickupDate || order.createdAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
          sourceModule: 'Orders',
          sourceRefId: order.orderId,
          description: `${order.placedByStaff ? 'Staff Assisted Order' : 'Online Wholesale Order'} — ${order.customerName} (${order.totalUnits} loaves)`,
          postedBy: staffSession.fullName,
          postedRole: staffSession.role,
          lines: [
            { accountCode: cashAcct, debit: order.totalAmount, credit: 0, memo: order.paymentRef || order.paymentType || 'Verified payment' },
            { accountCode: '4010', debit: 0, credit: order.totalAmount, memo: order.orderId },
          ],
        });
      }
      logAudit_(staffSession.fullName, staffSession.role, 'ORDER_STATUS', `${payload.orderId} -> ${nextStatus}${payload.notifyVia ? ' via ' + payload.notifyVia : ''}`);
      return jsonOut_({ status: 'success', emailSent, smsSent });
    }

    // --- 8A2. APPROVE OR REJECT CUSTOMER CREDIT PURCHASE ORDER (ACCOUNTS / ADMIN) ---
    if (action === 'approve_credit_order') {
      if (['Admin', 'Accounts'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Strict Control: Only Accounts / Cashier or Super Admin can approve or reject Customer Credit Purchase orders.' });
      }
      const decision = String(payload.decision || ''); // 'Credit Approved' | 'Credit Rejected'
      if (decision !== 'Credit Approved' && decision !== 'Credit Rejected') {
        return jsonOut_({ status: 'error', message: 'Decision must be Credit Approved or Credit Rejected.' });
      }
      const sheet = getOrdersSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Order not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.orderId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Order ID not found.' });

      const ord = rowToOrder_(sheet.getRange(targetRow, 1, 1, ORDER_HEADERS.length).getValues()[0]);
      if (ord.paymentType !== 'Credit Purchase') {
        return jsonOut_({ status: 'error', message: `Order ${ord.orderId} is not a Credit Purchase order.` });
      }
      if (ord.creditApprovalStatus !== 'Pending Credit Approval') {
        return jsonOut_({ status: 'error', message: `Credit order ${ord.orderId} is already "${ord.creditApprovalStatus}".` });
      }

      const approverLabel = `${staffSession.fullName} (${staffSession.role})`;
      const note = String(payload.note || '').trim();
      const mergedNote = note ? (ord.notes ? `${ord.notes} | ${decision}: ${note}` : `${decision}: ${note}`) : ord.notes;

      if (decision === 'Credit Rejected') {
        sheet.getRange(targetRow, 14).setValue('Credit Rejected');
        sheet.getRange(targetRow, 17).setValue(mergedNote);
        sheet.getRange(targetRow, 22, 1, 5).setValues([['Credit Rejected', approverLabel, 0, 0, 'Cancelled']]);
        if (ord.customerCode) syncCustomerCreditUsedCell_(ord.customerCode);
        logAudit_(staffSession.fullName, staffSession.role, 'CREDIT_ORDER_REJECTED', `${ord.orderId} (${ord.customerName} — NGN ${ord.totalAmount})${note ? ': ' + note : ''}`);
        return jsonOut_({ status: 'success' });
      }

      // Approved -> Release to Dispatch (Payment Verified), post Dr 1110 AR / Cr 4010 Sales
      const nextDueDate = String(payload.creditDueDate || ord.creditDueDate || addDaysIso_(ord.pickupDate, 7)).trim();
      sheet.getRange(targetRow, 14).setValue('Payment Verified');
      sheet.getRange(targetRow, 17).setValue(mergedNote);
      sheet.getRange(targetRow, 21, 1, 6).setValues([[nextDueDate, 'Credit Approved', approverLabel, ord.amountPaid, ord.balanceDue, ord.amountPaid > 0 ? 'Partially Paid' : 'Unpaid']]);
      if (ord.customerCode) syncCustomerCreditUsedCell_(ord.customerCode);

      if (ord.totalAmount > 0) {
        safeAutoPostGl_({
          entryDate: (ord.pickupDate || ord.createdAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
          sourceModule: 'Credit_Orders',
          sourceRefId: ord.orderId,
          description: `Credit Purchase Order — ${ord.customerName} (${ord.totalUnits} loaves)`,
          postedBy: staffSession.fullName,
          postedRole: staffSession.role,
          lines: [
            { accountCode: '1110', debit: ord.totalAmount, credit: 0, memo: `Credit Approved (${ord.customerCode}) Due ${nextDueDate}` },
            { accountCode: '4010', debit: 0, credit: ord.totalAmount, memo: ord.orderId },
          ],
        });
      }

      logAudit_(staffSession.fullName, staffSession.role, 'CREDIT_ORDER_APPROVED', `${ord.orderId} (${ord.customerName} — NGN ${ord.totalAmount}, Due ${nextDueDate})`);
      return jsonOut_({ status: 'success', creditDueDate: nextDueDate });
    }

    // --- 8A3. RECORD CUSTOMER CREDIT REPAYMENT (FULL OR PARTIAL — ACCOUNTS / ADMIN) ---
    if (action === 'record_credit_payment') {
      if (['Admin', 'Accounts'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Accounts / Cashier or Super Admin can record customer credit repayments.' });
      }
      const amount = Math.round(Number(payload.amount || 0) * 100) / 100;
      if (!(amount > 0)) return jsonOut_({ status: 'error', message: 'Repayment amount must be greater than zero.' });

      const oSheet = getOrdersSheet_();
      const oLr = oSheet.getLastRow();
      if (oLr <= 1) return jsonOut_({ status: 'error', message: 'Order not found.' });
      const ids = oSheet.getRange(2, 1, oLr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.orderId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Order ID not found.' });

      const ord = rowToOrder_(oSheet.getRange(targetRow, 1, 1, ORDER_HEADERS.length).getValues()[0]);
      if (ord.paymentType !== 'Credit Purchase') {
        return jsonOut_({ status: 'error', message: `Order ${ord.orderId} is not a Credit Purchase order.` });
      }
      if (ord.creditApprovalStatus !== 'Credit Approved') {
        return jsonOut_({ status: 'error', message: `Order ${ord.orderId} must be Credit Approved before recording repayments.` });
      }
      if (ord.balanceDue <= 0) {
        return jsonOut_({ status: 'error', message: `Order ${ord.orderId} is already fully settled.` });
      }
      if (amount > ord.balanceDue + 0.01) {
        return jsonOut_({ status: 'error', message: `Repayment amount (NGN ${amount.toLocaleString()}) exceeds remaining balance due (NGN ${ord.balanceDue.toLocaleString()}).` });
      }

      const nowIso = new Date().toISOString();
      const payDate = String(payload.paymentDate || nowIso.slice(0, 10)).trim();
      const payMethod = String(payload.paymentMethod || 'Bank Transfer').trim();
      const payRef = String(payload.paymentRef || '').trim();
      const payNote = String(payload.notes || '').trim();
      const paymentId = 'CRP-' + payDate.replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);

      const receiptUrl = payload.receiptBase64
        ? saveReceiptToDrive_(payload.receiptBase64, payload.receiptMimeType, payload.receiptName, paymentId)
        : '';

      const nextPaid = Math.round((ord.amountPaid + amount) * 100) / 100;
      const nextBal = Math.max(0, Math.round((ord.totalAmount - nextPaid) * 100) / 100);
      const nextPayStatus = nextBal <= 0 ? 'Settled' : 'Partially Paid';

      // Auto-post GL: Dr Cash/Bank / Cr 1110 Accounts Receivable
      const cashAcct = paymentMethodToCashAccount_(payMethod);
      const glRes = safeAutoPostGl_({
        entryDate: payDate,
        sourceModule: 'Customer_Credit_Payment',
        sourceRefId: paymentId,
        description: `Credit Repayment (${ord.orderId}) — ${ord.customerName}`,
        postedBy: staffSession.fullName,
        postedRole: staffSession.role,
        lines: [
          { accountCode: cashAcct, debit: amount, credit: 0, memo: `${payMethod} ${payRef}`.trim() },
          { accountCode: '1110', debit: 0, credit: amount, memo: `${ord.customerCode} / ${ord.orderId}` },
        ],
      });

      getCreditPaymentsSheet_().appendRow([
        paymentId,
        nowIso,
        payDate,
        ord.orderId,
        ord.customerCode,
        ord.customerName,
        amount,
        payMethod,
        payRef,
        receiptUrl,
        staffSession.fullName,
        staffSession.role,
        glRes && glRes.entryId ? glRes.entryId : '',
        payNote,
      ]);

      oSheet.getRange(targetRow, 24, 1, 3).setValues([[nextPaid, nextBal, nextPayStatus]]);
      if (ord.customerCode) syncCustomerCreditUsedCell_(ord.customerCode);

      logAudit_(staffSession.fullName, staffSession.role, 'CREDIT_PAYMENT_RECORDED', `${paymentId} for ${ord.orderId} (${ord.customerName}): Paid NGN ${amount} via ${payMethod} -> Bal NGN ${nextBal} (${nextPayStatus})`);
      return jsonOut_({ status: 'success', paymentId, amountPaid: nextPaid, balanceDue: nextBal, creditPaymentStatus: nextPayStatus, glEntryId: glRes && glRes.entryId ? glRes.entryId : '' });
    }

    // --- 8B. CREATE MARKETER PRODUCT PICKUP REQUEST ---
    if (action === 'create_marketer_pickup') {
      if (['Admin', 'Dispatch', 'Marketer'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Marketers, Dispatch, or Admin can log product pickups.' });
      }
      const liveProducts = readProductsList_();
      const priceMap = {};
      liveProducts.forEach(p => { priceMap[p.id] = p; });

      const verifiedItems = [];
      let totalCollected = 0;
      let totalPickupValue = 0;
      (payload.items || []).forEach(it => {
        const prod = priceMap[it.id];
        const qty = Math.max(0, parseInt(it.collected, 10) || 0);
        if (prod && prod.active && qty > 0) {
          verifiedItems.push({
            id: prod.id,
            name: prod.name,
            price: prod.price,
            collected: qty,
            sold: 0,
            returned: 0,
            damaged: 0,
          });
          totalCollected += qty;
          totalPickupValue += qty * prod.price;
        }
      });
      if (verifiedItems.length === 0) {
        return jsonOut_({ status: 'error', message: 'Select at least one product quantity to collect.' });
      }

      const marketerName = staffSession.role === 'Marketer'
        ? staffSession.fullName
        : String(payload.marketerName || '').trim();
      if (!marketerName) {
        return jsonOut_({ status: 'error', message: 'Marketer name is required.' });
      }
      const marketerStaffId = staffSession.role === 'Marketer'
        ? staffSession.staffId
        : String(payload.marketerStaffId || '').trim();
      const salesPoint = String(payload.salesPoint || '').trim() || 'Main Bakery Sales Point';
      const businessDate = String(payload.businessDate || '').trim() || new Date().toISOString().slice(0, 10);
      const recordId = String(payload.recordId || '').trim() || ('MKT-' + businessDate.replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900));
      const summary = verifiedItems.map(i => `${i.name} x${i.collected}`).join('; ');

      getMarketerSalesSheet_().appendRow([
        recordId,
        new Date().toISOString(),
        businessDate,
        marketerName,
        marketerStaffId,
        salesPoint,
        summary,
        totalCollected,
        totalPickupValue,
        'Pending Approval',
        '',
        '',
        String(payload.pickupNotes || '').trim(),
        0,
        0,
        0,
        0,
        0,
        0,
        'Not Submitted',
        '',
        '',
        '',
        JSON.stringify(verifiedItems),
      ]);

      logAudit_(staffSession.fullName, staffSession.role, 'MARKETER_PICKUP_REQUEST', `${recordId}: ${marketerName} requested ${totalCollected} loaves from ${salesPoint}`);
      return jsonOut_({ status: 'success', recordId, totalCollected, totalPickupValue });
    }

    // --- 8C. APPROVE OR REJECT PRODUCT PICKUP (LEVEL 1 APPROVAL: DISPATCH OR ADMIN) ---
    if (action === 'approve_marketer_pickup') {
      if (['Admin', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Dispatch/Storekeeper or Admin can approve product pickups.' });
      }
      const decision = String(payload.decision || '');
      if (decision !== 'Approved' && decision !== 'Rejected') {
        return jsonOut_({ status: 'error', message: 'Decision must be Approved or Rejected.' });
      }
      const sheet = getMarketerSalesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Record not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.recordId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Marketer record ID not found.' });

      const rec = rowToMarketerSale_(sheet.getRange(targetRow, 1, 1, MARKETER_SALES_HEADERS.length).getValues()[0]);
      if (rec.pickupApprovalStatus === 'Approved' && rec.returnApprovalStatus !== 'Not Submitted') {
        return jsonOut_({ status: 'error', message: 'Cannot change pickup approval after returns have been submitted.' });
      }

      const approverLabel = `${staffSession.fullName} (${staffSession.role})`;
      const note = String(payload.note || '').trim();
      const mergedNote = note ? (rec.pickupNotes ? `${rec.pickupNotes} | ${decision}: ${note}` : `${decision}: ${note}`) : rec.pickupNotes;
      sheet.getRange(targetRow, 10, 1, 4).setValues([[decision, approverLabel, new Date().toISOString(), mergedNote]]);

      logAudit_(staffSession.fullName, staffSession.role, decision === 'Approved' ? 'MARKETER_PICKUP_APPROVED' : 'MARKETER_PICKUP_REJECTED', `${rec.recordId} (${rec.marketerName} - ${rec.totalCollected} loaves)${note ? ': ' + note : ''}`);
      return jsonOut_({ status: 'success' });
    }

    // --- 8D. SUBMIT SALES & PRODUCT RETURNS FOR APPROVAL ---
    if (action === 'submit_marketer_returns') {
      if (['Admin', 'Dispatch', 'Marketer'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Insufficient permissions to submit marketer sales and returns.' });
      }
      const sheet = getMarketerSalesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Record not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.recordId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Marketer record ID not found.' });

      const rec = rowToMarketerSale_(sheet.getRange(targetRow, 1, 1, MARKETER_SALES_HEADERS.length).getValues()[0]);
      if (staffSession.role === 'Marketer' && rec.marketerStaffId !== staffSession.staffId && rec.marketerName.toLowerCase() !== staffSession.fullName.toLowerCase()) {
        return jsonOut_({ status: 'error', message: 'You can only submit sales and returns for your own pickup sheets.' });
      }
      if (rec.pickupApprovalStatus !== 'Approved') {
        return jsonOut_({ status: 'error', message: 'Product pickup must be Approved before recording sales and returns.' });
      }
      if (rec.returnApprovalStatus === 'Approved' || rec.returnApprovalStatus === 'Settled') {
        return jsonOut_({ status: 'error', message: 'Returns are already approved/settled and locked.' });
      }

      const incomingMap = {};
      (payload.items || []).forEach(it => { incomingMap[it.id] = it; });

      let totalSold = 0;
      let totalReturned = 0;
      let expectedSalesValue = 0;
      const updatedItems = rec.items.map(it => {
        const upd = incomingMap[it.id] || {};
        const sold = Math.max(0, parseInt(upd.sold, 10) || 0);
        const returned = Math.max(0, parseInt(upd.returned, 10) || 0);
        const damaged = Math.max(0, Math.min(returned, parseInt(upd.damaged, 10) || 0));
        totalSold += sold;
        totalReturned += returned;
        expectedSalesValue += sold * Number(it.price || 0);
        return {
          id: it.id,
          name: it.name,
          price: Number(it.price || 0),
          collected: Number(it.collected || 0),
          sold,
          returned,
          damaged,
        };
      });

      const variance = rec.totalCollected - (totalSold + totalReturned);
      const amountRemitted = Math.max(0, Number(payload.amountRemitted || 0));
      const remittanceBalance = expectedSalesValue - amountRemitted;
      const returnNotes = String(payload.returnNotes || '').trim();

      sheet.getRange(targetRow, 14, 1, 11).setValues([[
        totalSold,
        totalReturned,
        variance,
        expectedSalesValue,
        amountRemitted,
        remittanceBalance,
        'Pending Approval',
        '',
        '',
        returnNotes,
        JSON.stringify(updatedItems),
      ]]);

      logAudit_(staffSession.fullName, staffSession.role, 'MARKETER_RETURN_SUBMITTED', `${rec.recordId} (${rec.marketerName}): Sold ${totalSold}, Returned ${totalReturned}, Var ${variance}, Remitted NGN ${amountRemitted}`);
      return jsonOut_({ status: 'success', totalSold, totalReturned, variance, expectedSalesValue, remittanceBalance });
    }

    // --- 8E. APPROVE / REJECT RETURNS (LEVEL 2: DISPATCH/ADMIN) OR SETTLE REMITTANCE (LEVEL 3: ACCOUNTS/ADMIN) ---
    if (action === 'approve_marketer_return') {
      const decision = String(payload.decision || '');
      if (['Approved', 'Rejected', 'Settled'].indexOf(decision) === -1) {
        return jsonOut_({ status: 'error', message: 'Decision must be Approved, Rejected, or Settled.' });
      }
      if ((decision === 'Approved' || decision === 'Rejected') && ['Admin', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Dispatch/Storekeeper or Admin can approve or reject physical returns.' });
      }
      if (decision === 'Settled' && ['Admin', 'Accounts'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Accounts or Admin can confirm remittance settlement.' });
      }

      const sheet = getMarketerSalesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Record not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.recordId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Marketer record ID not found.' });

      const rec = rowToMarketerSale_(sheet.getRange(targetRow, 1, 1, MARKETER_SALES_HEADERS.length).getValues()[0]);
      if (rec.returnApprovalStatus === 'Not Submitted') {
        return jsonOut_({ status: 'error', message: 'Sales and returns have not been submitted for this pickup yet.' });
      }
      if (decision === 'Settled' && rec.returnApprovalStatus !== 'Approved' && staffSession.role !== 'Admin') {
        return jsonOut_({ status: 'error', message: 'Physical returns must be Approved by Dispatch before Accounts settlement.' });
      }

      const approverLabel = `${staffSession.fullName} (${staffSession.role})`;
      const note = String(payload.note || '').trim();
      const mergedNote = note ? (rec.returnNotes ? `${rec.returnNotes} | ${decision}: ${note}` : `${decision}: ${note}`) : rec.returnNotes;

      // Allow Accounts/Admin to confirm updated remitted amount at settlement if passed
      if (decision === 'Settled' && payload.amountRemitted !== undefined && payload.amountRemitted !== '') {
        const remitted = Math.max(0, Number(payload.amountRemitted || 0));
        sheet.getRange(targetRow, 18, 1, 2).setValues([[remitted, rec.expectedSalesValue - remitted]]);
      }

      sheet.getRange(targetRow, 20, 1, 4).setValues([[decision, approverLabel, new Date().toISOString(), mergedNote]]);

      const auditTag = decision === 'Settled' ? 'MARKETER_SETTLED' : (decision === 'Approved' ? 'MARKETER_RETURN_APPROVED' : 'MARKETER_RETURN_REJECTED');
      if (decision === 'Settled' && rec.expectedSalesValue > 0) {
        const effRemit = payload.amountRemitted !== undefined && payload.amountRemitted !== '' ? Math.max(0, Number(payload.amountRemitted || 0)) : rec.amountRemitted;
        const remitted = Math.min(rec.expectedSalesValue, Math.max(0, effRemit));
        const bal = Math.max(0, rec.expectedSalesValue - remitted);
        const mkLines = [];
        if (remitted > 0) mkLines.push({ accountCode: '1020', debit: remitted, credit: 0, memo: `Remitted by ${rec.marketerName}` });
        if (bal > 0) mkLines.push({ accountCode: '1110', debit: bal, credit: 0, memo: `Balance due (${rec.marketerName})` });
        mkLines.push({ accountCode: '4030', debit: 0, credit: rec.expectedSalesValue, memo: `${rec.totalSold} loaves sold` });
        safeAutoPostGl_({
          entryDate: rec.businessDate,
          sourceModule: 'Marketer_Sales',
          sourceRefId: rec.recordId,
          description: `Marketer Sales Settlement — ${rec.marketerName}`,
          postedBy: staffSession.fullName,
          postedRole: staffSession.role,
          lines: mkLines,
        });
      }
      logAudit_(staffSession.fullName, staffSession.role, auditTag, `${rec.recordId} (${rec.marketerName}: Sold ${rec.totalSold}, Returned ${rec.totalReturned})${note ? ' — ' + note : ''}`);
      return jsonOut_({ status: 'success' });
    }

    // --- 8F. CREATE / UPDATE RAW MATERIAL MASTER (ADMIN OR STOREKEEPER) ---
    if (action === 'save_raw_material') {
      if (['Admin', 'Storekeeper'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Admin or Storekeeper can manage raw material definitions.' });
      }
      const sheet = getRawMaterialsSheet_();
      const lr = sheet.getLastRow();
      const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, RAW_MATERIAL_HEADERS.length).getValues() : [];
      const m = payload.material || {};
      const name = String(m.materialName || '').trim();
      if (!name) return jsonOut_({ status: 'error', message: 'Material name is required.' });

      let targetRow = -1;
      let existing = null;
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i][0]) === String(m.materialId)) {
          targetRow = i + 2;
          existing = rowToRawMaterial_(rows[i]);
          break;
        }
      }

      const category = String(m.category || 'Flour & Dry Mix').trim();
      const unit = String(m.unit || '50kg Bag').trim();
      const reorderLevel = Math.max(0, Number(m.reorderLevel || 0));
      const maxLevel = Math.max(reorderLevel, Number(m.maxLevel || 0));
      const unitCost = Math.max(0, Number(m.unitCost || 0));
      const location = String(m.storageLocation || 'Main Dry Store').trim();
      const activeStr = m.active === false ? 'FALSE' : 'TRUE';

      if (targetRow > -1) {
        // Preserve Current Stock (stock only changes via approved transactions!)
        const curStock = existing.currentStock;
        const stockValue = curStock * unitCost;
        const status = computeStockStatus_(curStock, reorderLevel, maxLevel);
        sheet.getRange(targetRow, 2, 1, 12).setValues([[
          name, category, unit, curStock, reorderLevel, maxLevel, unitCost,
          stockValue, status, location, existing.lastRestockedAt, activeStr
        ]]);
        logAudit_(staffSession.fullName, staffSession.role, 'UPDATE_RAW_MATERIAL', `${m.materialId} (${name}) — Min: ${reorderLevel}, Par: ${maxLevel}, Cost: NGN ${unitCost}`);
        return jsonOut_({ status: 'success', materialId: m.materialId });
      } else {
        const newId = 'RM-' + String(lr).padStart(3, '0');
        const status = computeStockStatus_(0, reorderLevel, maxLevel);
        sheet.appendRow([
          newId, name, category, unit, 0, reorderLevel, maxLevel, unitCost,
          0, status, location, '', activeStr
        ]);
        logAudit_(staffSession.fullName, staffSession.role, 'ADD_RAW_MATERIAL', `${newId} (${name} / ${unit}) — Min: ${reorderLevel}, Par: ${maxLevel}`);
        return jsonOut_({ status: 'success', materialId: newId });
      }
    }

    // --- 8G. CREATE STORE INVENTORY TRANSACTION (RECEIVE GRN / ISSUE TO PRODUCTION / ADJUSTMENT) ---
    if (action === 'create_inventory_txn') {
      if (['Admin', 'Storekeeper', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Storekeeper, Dispatch, or Admin can log store inventory movements.' });
      }
      const txnType = String(payload.txnType || 'Receive (GRN)');
      if (['Receive (GRN)', 'Issue to Pre-Mix Unit', 'Issue to Mixing Unit', 'Issue to Production', 'Stock Adjustment'].indexOf(txnType) === -1) {
        return jsonOut_({ status: 'error', message: 'Invalid transaction type.' });
      }

      const matSheet = getRawMaterialsSheet_();
      const matLr = matSheet.getLastRow();
      const matRows = matLr > 1 ? matSheet.getRange(2, 1, matLr - 1, RAW_MATERIAL_HEADERS.length).getValues() : [];
      let mat = null;
      for (let i = 0; i < matRows.length; i++) {
        if (String(matRows[i][0]) === String(payload.materialId)) {
          mat = rowToRawMaterial_(matRows[i]);
          break;
        }
      }
      if (!mat) return jsonOut_({ status: 'error', message: 'Raw material not found.' });

      const qty = Number(payload.quantity || 0);
      if (txnType === 'Stock Adjustment') {
        if (qty === 0) return jsonOut_({ status: 'error', message: 'Adjustment quantity cannot be zero.' });
      } else {
        if (!(qty > 0)) return jsonOut_({ status: 'error', message: 'Quantity must be greater than zero.' });
      }
      if ((txnType === 'Issue to Production' || txnType === 'Issue to Pre-Mix Unit' || txnType === 'Issue to Mixing Unit') && qty > mat.currentStock) {
        return jsonOut_({ status: 'error', message: `Insufficient stock for ${mat.materialName}. Available: ${mat.currentStock} ${mat.unit}.` });
      }

      const unitCost = payload.unitCost !== undefined && payload.unitCost !== ''
        ? Math.max(0, Number(payload.unitCost))
        : mat.unitCost;
      const totalValue = Math.abs(qty) * unitCost;
      const businessDate = String(payload.businessDate || '').trim() || new Date().toISOString().slice(0, 10);
      const prefix = txnType === 'Receive (GRN)' ? 'GRN' : (txnType === 'Issue to Pre-Mix Unit' ? 'PMX' : (txnType === 'Issue to Mixing Unit' ? 'MIX' : (txnType === 'Issue to Production' ? 'ISS' : 'ADJ')));
      const txnId = String(payload.txnId || '').trim() || `${prefix}-${businessDate.replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

      const waybillUrl = payload.waybillBase64
        ? saveWaybillToDrive_(payload.waybillBase64, payload.waybillMimeType, payload.waybillName, txnId)
        : '';

      const isGrn = txnType === 'Receive (GRN)';
      const settingsMap = readSettingsMap_();
      const alertDays = Number(settingsMap.expiryAlertDays || 30);
      const batchLotNo = isGrn ? String(payload.batchLotNo || '').trim() : '';
      const manufactureDate = isGrn ? String(payload.manufactureDate || '').trim() : '';
      const expiryDate = isGrn ? String(payload.expiryDate || '').trim() : '';
      const shelfInfo = isGrn ? computeShelfLifeStatus_(expiryDate, alertDays) : { status: 'N/A', daysRemaining: null };
      const initialApprovalStatus = isGrn ? 'Pending QA/QC Vetting' : 'Pending Level 1';
      const initialQaqcStatus = isGrn ? 'Pending QA/QC Vetting' : 'N/A';

      getInventoryTxnsSheet_().appendRow([
        txnId,
        new Date().toISOString(),
        businessDate,
        txnType,
        mat.materialId,
        mat.materialName,
        mat.unit,
        qty,
        unitCost,
        totalValue,
        String(payload.counterparty || '').trim(),
        String(payload.waybillRef || '').trim(),
        String(payload.storageLocation || mat.storageLocation).trim(),
        '', // Stock Before (stamped on final approval)
        '', // Stock After (stamped on final approval)
        staffSession.fullName,
        staffSession.role,
        initialApprovalStatus,
        '',
        '',
        '',
        '',
        String(payload.notes || '').trim(),
        waybillUrl,
        batchLotNo,
        manufactureDate,
        expiryDate,
        shelfInfo.status,
        initialQaqcStatus,
        '',
        '',
        '',
        '',
      ]);

      logAudit_(staffSession.fullName, staffSession.role, 'INVENTORY_TXN_REQUEST', `${txnId} [${txnType}]: ${qty} ${mat.unit} of ${mat.materialName}${expiryDate ? ' (Exp: ' + expiryDate + ' — ' + shelfInfo.status + ')' : ''} -> ${initialApprovalStatus}`);
      return jsonOut_({ status: 'success', txnId, waybillUrl, approvalStatus: initialApprovalStatus, shelfLifeStatus: shelfInfo.status });
    }

    // --- 8H. MULTI-LEVEL APPROVAL FOR STORE INVENTORY (L1 PHYSICAL VERIFY / L2 ACCOUNTS POST / REJECT) ---
    if (action === 'approve_inventory_txn') {
      const decision = String(payload.decision || ''); // 'level1_approve' | 'level2_approve' | 'reject'
      if (['level1_approve', 'level2_approve', 'reject'].indexOf(decision) === -1) {
        return jsonOut_({ status: 'error', message: 'Invalid approval decision.' });
      }

      const txnSheet = getInventoryTxnsSheet_();
      const lr = txnSheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Transaction not found.' });
      const ids = txnSheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.txnId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Transaction ID not found.' });

      const txn = rowToInventoryTxn_(txnSheet.getRange(targetRow, 1, 1, INVENTORY_TXN_HEADERS.length).getValues()[0]);
      if (txn.approvalStatus === 'Approved' || txn.approvalStatus === 'Rejected' || txn.approvalStatus === 'QA/QC Rejected') {
        return jsonOut_({ status: 'error', message: `Transaction ${txn.txnId} is already ${txn.approvalStatus}.` });
      }
      if (txn.txnType === 'Receive (GRN)' && (decision === 'level1_approve' || decision === 'level2_approve')) {
        if (txn.approvalStatus === 'Pending QA/QC Vetting' || txn.qaqcStatus === 'Pending QA/QC Vetting' || txn.qaqcStatus === 'QA/QC Rejected') {
          return jsonOut_({ status: 'error', message: `BLOCKED: Incoming delivery ${txn.txnId} must pass QA/QC Expiry & Quality Vetting before Store approval or stock posting.` });
        }
      }

      const approverLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      const note = String(payload.note || '').trim();
      const mergedNotes = note ? (txn.notes ? `${txn.notes} | ${note}` : note) : txn.notes;

      // Helper to post stock change into Raw_Materials sheet atomically
      const applyStockPosting_ = () => {
        const matSheet = getRawMaterialsSheet_();
        const mLr = matSheet.getLastRow();
        const mRows = mLr > 1 ? matSheet.getRange(2, 1, mLr - 1, RAW_MATERIAL_HEADERS.length).getValues() : [];
        let matRow = -1;
        let mat = null;
        for (let i = 0; i < mRows.length; i++) {
          if (String(mRows[i][0]) === String(txn.materialId)) {
            matRow = i + 2;
            mat = rowToRawMaterial_(mRows[i]);
            break;
          }
        }
        if (!mat) throw new Error('Linked raw material not found in Raw_Materials sheet.');

        const stockBefore = mat.currentStock;
        let stockAfter = stockBefore;
        if (txn.txnType === 'Receive (GRN)') stockAfter = stockBefore + txn.quantity;
        else if (txn.txnType === 'Issue to Production' || txn.txnType === 'Issue to Pre-Mix Unit' || txn.txnType === 'Issue to Mixing Unit') stockAfter = stockBefore - txn.quantity;
        else stockAfter = stockBefore + txn.quantity; // Stock Adjustment (+/-)

        if (stockAfter < 0) {
          throw new Error(`Cannot post: resulting stock (${stockAfter} ${mat.unit}) would be negative. Current stock is ${stockBefore}.`);
        }

        const effectiveCost = txn.txnType === 'Receive (GRN)' && txn.unitCost > 0 ? txn.unitCost : mat.unitCost;
        const nextVal = stockAfter * effectiveCost;
        const nextStatus = computeStockStatus_(stockAfter, mat.reorderLevel, mat.maxLevel);
        const nextRestocked = txn.txnType === 'Receive (GRN)' ? nowIso : mat.lastRestockedAt;

        matSheet.getRange(matRow, 5, 1, 8).setValues([[
          stockAfter, mat.reorderLevel, mat.maxLevel, effectiveCost,
          nextVal, nextStatus, mat.storageLocation, nextRestocked
        ]]);
        return { stockBefore, stockAfter, nextStatus };
      };

      if (decision === 'reject') {
        if (['Admin', 'Dispatch', 'Accounts', 'QAQC'].indexOf(staffSession.role) === -1) {
          return jsonOut_({ status: 'error', message: 'Only QA/QC, Dispatch, Accounts, or Admin can reject store transactions.' });
        }
        if (txn.approvalStatus === 'Pending Level 1') {
          txnSheet.getRange(targetRow, 18, 1, 3).setValues([['Rejected', approverLabel, nowIso]]);
        } else {
          txnSheet.getRange(targetRow, 18).setValue('Rejected');
          txnSheet.getRange(targetRow, 21, 1, 2).setValues([[approverLabel, nowIso]]);
        }
        txnSheet.getRange(targetRow, 23).setValue(mergedNotes);
        logAudit_(staffSession.fullName, staffSession.role, 'INVENTORY_TXN_REJECTED', `${txn.txnId} (${txn.materialName})${note ? ': ' + note : ''}`);
        return jsonOut_({ status: 'success' });
      }

      if (decision === 'level1_approve') {
        if (txn.approvalStatus !== 'Pending Level 1') {
          return jsonOut_({ status: 'error', message: 'Transaction is not awaiting Level 1 approval.' });
        }
        if (txn.txnType === 'Stock Adjustment') {
          if (staffSession.role !== 'Admin') {
            return jsonOut_({ status: 'error', message: 'Stock Adjustments require Admin approval.' });
          }
          const posted = applyStockPosting_();
          txnSheet.getRange(targetRow, 14, 1, 2).setValues([[posted.stockBefore, posted.stockAfter]]);
          txnSheet.getRange(targetRow, 18, 1, 6).setValues([['Approved', approverLabel, nowIso, approverLabel, nowIso, mergedNotes]]);
          logAudit_(staffSession.fullName, 'Admin', 'INVENTORY_ADJ_APPROVED', `${txn.txnId}: ${txn.materialName} ${posted.stockBefore} -> ${posted.stockAfter} (${posted.nextStatus})`);
          return jsonOut_({ status: 'success', stockAfter: posted.stockAfter, stockStatus: posted.nextStatus });
        }

        if (['Admin', 'Dispatch'].indexOf(staffSession.role) === -1) {
          return jsonOut_({ status: 'error', message: 'Level 1 Physical Count Verification requires Dispatch/Supervisor or Admin.' });
        }
        // Prevent Storekeeper self-approval (Admin exempt for emergency override)
        if (staffSession.role !== 'Admin' && txn.requestedBy === staffSession.fullName) {
          return jsonOut_({ status: 'error', message: 'Separation of duties: You cannot approve your own inventory request.' });
        }

        if (txn.txnType === 'Issue to Production' || txn.txnType === 'Issue to Pre-Mix Unit' || txn.txnType === 'Issue to Mixing Unit') {
          const posted = applyStockPosting_();
          txnSheet.getRange(targetRow, 14, 1, 2).setValues([[posted.stockBefore, posted.stockAfter]]);
          txnSheet.getRange(targetRow, 18, 1, 3).setValues([['Approved', approverLabel, nowIso]]);
          txnSheet.getRange(targetRow, 23).setValue(mergedNotes);
          if (txn.txnType === 'Issue to Pre-Mix Unit') {
            createPreMixIncomingFromStore_(txn, approverLabel);
          } else if (txn.txnType === 'Issue to Mixing Unit') {
            createMixingIncomingFromStore_(txn, approverLabel);
          }
          const auditCode = txn.txnType === 'Issue to Pre-Mix Unit'
            ? 'INVENTORY_PREMIX_APPROVED'
            : (txn.txnType === 'Issue to Mixing Unit' ? 'INVENTORY_MIXING_APPROVED' : 'INVENTORY_ISSUE_APPROVED');
          const destTag = txn.txnType === 'Issue to Pre-Mix Unit'
            ? 'to Pre-Mix Unit'
            : (txn.txnType === 'Issue to Mixing Unit' ? 'to Mixing Unit' : 'to Production');
          if (txn.totalValue > 0) {
            const isPkgMat = txn.materialName.toLowerCase().indexOf('nylon') > -1 || txn.materialName.toLowerCase().indexOf('packag') > -1;
            safeAutoPostGl_({
              entryDate: txn.businessDate,
              sourceModule: 'Store_Issue',
              sourceRefId: txn.txnId,
              description: `Material Issued (${txn.txnType}): ${txn.materialName} x${txn.quantity} ${txn.unit}`,
              postedBy: staffSession.fullName,
              postedRole: staffSession.role,
              lines: [
                { accountCode: isPkgMat ? '5020' : '5010', debit: txn.totalValue, credit: 0, memo: txn.txnType },
                { accountCode: '1210', debit: 0, credit: txn.totalValue, memo: txn.materialName },
              ],
            });
          }
          logAudit_(staffSession.fullName, staffSession.role, auditCode, `${txn.txnId}: Issued ${txn.quantity} ${txn.unit} of ${txn.materialName} ${destTag} (${posted.stockBefore} -> ${posted.stockAfter})`);
          return jsonOut_({ status: 'success', stockAfter: posted.stockAfter, stockStatus: posted.nextStatus });
        }

        // Receive (GRN) moves to Level 1 Approved -> awaits Level 2 (Accounts/Admin)
        txnSheet.getRange(targetRow, 18, 1, 3).setValues([['Level 1 Approved', approverLabel, nowIso]]);
        txnSheet.getRange(targetRow, 23).setValue(mergedNotes);
        logAudit_(staffSession.fullName, staffSession.role, 'INVENTORY_GRN_L1_APPROVED', `${txn.txnId}: Physical count verified (${txn.quantity} ${txn.unit} ${txn.materialName})`);
        return jsonOut_({ status: 'success' });
      }

      // Level 2 Final Approval (Accounts or Admin) for Receive (GRN)
      if (decision === 'level2_approve') {
        if (['Admin', 'Accounts'].indexOf(staffSession.role) === -1) {
          return jsonOut_({ status: 'error', message: 'Level 2 GRN Invoice & Stock Posting requires Accounts or Admin.' });
        }
        if (txn.txnType !== 'Receive (GRN)') {
          return jsonOut_({ status: 'error', message: 'Level 2 approval only applies to Raw Material Receives (GRN).' });
        }
        if (txn.approvalStatus !== 'Level 1 Approved' && staffSession.role !== 'Admin') {
          return jsonOut_({ status: 'error', message: 'Physical count (Level 1) must be approved by Dispatch before Accounts Level 2 posting.' });
        }
        const posted = applyStockPosting_();
        txnSheet.getRange(targetRow, 14, 1, 2).setValues([[posted.stockBefore, posted.stockAfter]]);
        if (txn.approvalStatus === 'Pending Level 1') {
          // Admin dual-approval shortcut
          txnSheet.getRange(targetRow, 18, 1, 6).setValues([['Approved', approverLabel, nowIso, approverLabel, nowIso, mergedNotes]]);
        } else {
          txnSheet.getRange(targetRow, 18).setValue('Approved');
          txnSheet.getRange(targetRow, 21, 1, 3).setValues([[approverLabel, nowIso, mergedNotes]]);
        }
        if (txn.totalValue > 0) {
          safeAutoPostGl_({
            entryDate: txn.businessDate,
            sourceModule: 'Store_GRN',
            sourceRefId: txn.txnId,
            description: `Raw Material GRN: ${txn.materialName} x${txn.quantity} ${txn.unit} (${txn.counterparty})`,
            postedBy: staffSession.fullName,
            postedRole: staffSession.role,
            lines: [
              { accountCode: '1210', debit: txn.totalValue, credit: 0, memo: txn.materialName },
              { accountCode: '2010', debit: 0, credit: txn.totalValue, memo: txn.counterparty || 'Supplier' },
            ],
          });
        }
        logAudit_(staffSession.fullName, staffSession.role, 'INVENTORY_GRN_POSTED', `${txn.txnId}: Credited +${txn.quantity} ${txn.unit} of ${txn.materialName} (${posted.stockBefore} -> ${posted.stockAfter}, ${posted.nextStatus})`);
        return jsonOut_({ status: 'success', stockAfter: posted.stockAfter, stockStatus: posted.nextStatus });
      }
    }

    // --- 8H2. QA/QC VETTING FOR INCOMING STORE ITEMS (EXPIRY DATE & QUALITY CONTROL GATE) ---
    if (action === 'vet_inventory_qaqc') {
      if (['Admin', 'QAQC'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Strict Control: Only QA/QC Inspector or Super Admin can vet incoming Store deliveries for expiry and quality.' });
      }
      const decision = String(payload.decision || ''); // 'QA/QC Passed' | 'QA/QC Rejected'
      if (decision !== 'QA/QC Passed' && decision !== 'QA/QC Rejected') {
        return jsonOut_({ status: 'error', message: 'Decision must be QA/QC Passed or QA/QC Rejected.' });
      }

      const txnSheet = getInventoryTxnsSheet_();
      const lr = txnSheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Transaction not found.' });
      const ids = txnSheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.txnId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'GRN Transaction ID not found.' });

      const txn = rowToInventoryTxn_(txnSheet.getRange(targetRow, 1, 1, INVENTORY_TXN_HEADERS.length).getValues()[0]);
      if (txn.txnType !== 'Receive (GRN)') {
        return jsonOut_({ status: 'error', message: 'QA/QC incoming vetting only applies to Store Receive (GRN) deliveries.' });
      }
      if (txn.approvalStatus !== 'Pending QA/QC Vetting' && txn.qaqcStatus !== 'Pending QA/QC Vetting') {
        return jsonOut_({ status: 'error', message: `Delivery ${txn.txnId} is already "${txn.approvalStatus}" (QA/QC: ${txn.qaqcStatus}).` });
      }
      if (staffSession.role !== 'Admin' && txn.requestedBy === staffSession.fullName) {
        return jsonOut_({ status: 'error', message: 'Separation of duties: You cannot QA/QC vet a store delivery you logged yourself.' });
      }

      const settingsMap = readSettingsMap_();
      const alertDays = Number(settingsMap.expiryAlertDays || 30);
      const batchLotNo = String(payload.batchLotNo !== undefined ? payload.batchLotNo : txn.batchLotNo).trim();
      const manufactureDate = String(payload.manufactureDate !== undefined ? payload.manufactureDate : txn.manufactureDate).trim();
      const expiryDate = String(payload.expiryDate !== undefined ? payload.expiryDate : txn.expiryDate).trim();
      const shelfInfo = computeShelfLifeStatus_(expiryDate, alertDays);

      // Strict hard-block against approving expired raw materials into Store!
      if (decision === 'QA/QC Passed' && shelfInfo.status === 'Expired') {
        return jsonOut_({
          status: 'error',
          message: `BLOCKED: ${txn.materialName} (${txn.txnId}) is EXPIRED (Expiry Date: ${expiryDate}). QA/QC cannot pass expired stock into Store — please reject and quarantine for supplier return.`
        });
      }

      const checklist = Array.isArray(payload.checklist) && payload.checklist.length > 0
        ? payload.checklist.map(c => ({ key: String(c.key || ''), label: String(c.label || ''), passed: Boolean(c.passed) }))
        : DEFAULT_STORE_QAQC_CHECKLIST.map(c => ({ ...c, passed: decision === 'QA/QC Passed' }));

      const qaqcNotes = String(payload.qaqcNotes || '').trim();
      if (decision === 'QA/QC Rejected' && !qaqcNotes) {
        return jsonOut_({ status: 'error', message: 'Provide a clear QA/QC rejection reason (e.g., expired, torn bags, pest/moisture damage).' });
      }

      const inspectorLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      const nextApprovalStatus = decision === 'QA/QC Passed' ? 'Pending Level 1' : 'QA/QC Rejected';

      txnSheet.getRange(targetRow, 18).setValue(nextApprovalStatus);
      txnSheet.getRange(targetRow, 25, 1, 9).setValues([[
        batchLotNo,
        manufactureDate,
        expiryDate,
        shelfInfo.status,
        decision,
        JSON.stringify(checklist),
        inspectorLabel,
        nowIso,
        qaqcNotes,
      ]]);

      const auditAction = decision === 'QA/QC Passed' ? 'INVENTORY_QAQC_PASSED' : 'INVENTORY_QAQC_REJECTED';
      logAudit_(
        staffSession.fullName,
        staffSession.role,
        auditAction,
        `${txn.txnId} (${txn.materialName} x${txn.quantity} ${txn.unit}): ${decision}${expiryDate ? ' | Exp: ' + expiryDate + ' (' + shelfInfo.status + ')' : ''}${batchLotNo ? ' | Lot: ' + batchLotNo : ''}${qaqcNotes ? ' — ' + qaqcNotes : ''}`
      );
      return jsonOut_({ status: 'success', approvalStatus: nextApprovalStatus, qaqcStatus: decision, shelfLifeStatus: shelfInfo.status });
    }

    // --- 8I. PRE-MIX UNIT: CONFIRM OR REJECT RECEIPT OF RAW MATERIALS FROM STORE ---
    if (action === 'confirm_premix_receipt') {
      if (['Admin', 'PreMix', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Pre-Mix Operator, Dispatch Supervisor, or Admin can confirm Pre-Mix receipts.' });
      }
      const decision = String(payload.decision || 'Received'); // 'Received' | 'Discrepancy Flagged'
      if (decision !== 'Received' && decision !== 'Discrepancy Flagged') {
        return jsonOut_({ status: 'error', message: 'Decision must be Received or Discrepancy Flagged.' });
      }
      const sheet = getPreMixReceivesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Pre-Mix receive record not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.receiveId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Receive ID not found.' });

      const rec = rowToPreMixReceive_(sheet.getRange(targetRow, 1, 1, PREMIX_RECEIVE_HEADERS.length).getValues()[0]);
      if (rec.receiptStatus === 'Received') {
        return jsonOut_({ status: 'error', message: `Receipt ${rec.receiveId} has already been confirmed into Pre-Mix stock.` });
      }

      const receiverLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      const note = String(payload.note || '').trim();
      const mergedNotes = note ? (rec.notes ? `${rec.notes} | ${note}` : note) : rec.notes;

      if (decision === 'Discrepancy Flagged') {
        sheet.getRange(targetRow, 15, 1, 4).setValues([['Discrepancy Flagged', receiverLabel, nowIso, mergedNotes]]);
        logAudit_(staffSession.fullName, staffSession.role, 'PREMIX_RECEIPT_FLAGGED', `${rec.receiveId} (${rec.storeTxnId} - ${rec.materialName}): ${note || 'Discrepancy flagged'}`);
        return jsonOut_({ status: 'success' });
      }

      const qtyConfirmed = payload.qtyConfirmed !== undefined && payload.qtyConfirmed !== ''
        ? Number(payload.qtyConfirmed)
        : rec.qtyIssuedByStore;
      if (!(qtyConfirmed > 0)) {
        return jsonOut_({ status: 'error', message: 'Confirmed quantity received must be greater than zero.' });
      }
      const variance = rec.qtyIssuedByStore - qtyConfirmed;
      const confirmedVal = qtyConfirmed * rec.unitCost;

      // Credit confirmed raw material quantity into PreMix_Stock
      const nextStock = creditPreMixStock_(rec.materialId, rec.materialName, rec.unit, qtyConfirmed, rec.unitCost);

      sheet.getRange(targetRow, 9, 1, 10).setValues([[
        qtyConfirmed,
        variance,
        rec.unitCost,
        confirmedVal,
        rec.batchRef,
        rec.storeApprovedBy,
        'Received',
        receiverLabel,
        nowIso,
        mergedNotes,
      ]]);

      logAudit_(staffSession.fullName, staffSession.role, 'PREMIX_RECEIPT_CONFIRMED', `${rec.receiveId} (${rec.storeTxnId}): Confirmed +${qtyConfirmed} ${rec.unit} of ${rec.materialName} (Var: ${variance}, Pre-Mix Stock: ${nextStock})`);
      return jsonOut_({ status: 'success', qtyConfirmed, variance, currentPreMixStock: nextStock });
    }

    // --- 8J. PRE-MIX UNIT: RECORD PRE-MIX BATCH / ISSUE RAW MATERIALS TO PRODUCTION ---
    if (action === 'create_premix_issue') {
      if (['Admin', 'PreMix', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Pre-Mix Operator, Dispatch, or Admin can record Pre-Mix batches and production issues.' });
      }
      const issueMode = String(payload.issueMode || 'Blended Pre-Mix Batch');
      if (issueMode !== 'Blended Pre-Mix Batch' && issueMode !== 'Direct Raw Material Issue') {
        return jsonOut_({ status: 'error', message: 'Invalid Pre-Mix issue mode.' });
      }
      const batchName = String(payload.batchName || '').trim();
      if (!batchName) return jsonOut_({ status: 'error', message: 'Pre-Mix Batch Name / Description is required.' });

      const stSheet = getPreMixStockSheet_();
      const stLr = stSheet.getLastRow();
      const stRows = stLr > 1 ? stSheet.getRange(2, 1, stLr - 1, PREMIX_STOCK_HEADERS.length).getValues() : [];
      const stockMap = {};
      stRows.forEach(r => {
        const s = rowToPreMixStock_(r);
        stockMap[s.materialId] = s;
      });

      const verifiedIngredients = [];
      let totalMaterialCost = 0;
      const incoming = payload.ingredients || [];
      for (let i = 0; i < incoming.length; i++) {
        const it = incoming[i];
        const qty = Number(it.qty || 0);
        if (!(qty > 0)) continue;
        const stItem = stockMap[it.materialId];
        if (!stItem) {
          return jsonOut_({ status: 'error', message: `Material ${it.materialId} not found in Pre-Mix Stock.` });
        }
        if (qty > stItem.currentStock) {
          return jsonOut_({ status: 'error', message: `Insufficient Pre-Mix stock for ${stItem.materialName}. Available: ${stItem.currentStock} ${stItem.unit}.` });
        }
        const lineCost = qty * stItem.unitCost;
        totalMaterialCost += lineCost;
        verifiedIngredients.push({
          materialId: stItem.materialId,
          materialName: stItem.materialName,
          unit: stItem.unit,
          qty: qty,
          unitCost: stItem.unitCost,
          lineCost: lineCost,
        });
      }

      if (verifiedIngredients.length === 0) {
        return jsonOut_({ status: 'error', message: 'Select at least one raw material from Pre-Mix Stock to include.' });
      }

      const businessDate = String(payload.businessDate || '').trim() || new Date().toISOString().slice(0, 10);
      const issueId = String(payload.issueId || '').trim() || ('PMI-' + businessDate.replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900));
      const summary = verifiedIngredients.map(x => `${x.materialName} x${x.qty} ${x.unit}`).join('; ');

      getPreMixIssuesSheet_().appendRow([
        issueId,
        new Date().toISOString(),
        businessDate,
        issueMode,
        batchName,
        String(payload.targetProduct || '').trim(),
        Math.max(0, Number(payload.outputQty || 0)),
        String(payload.outputUnit || 'Batch').trim(),
        String(payload.productionShift || '').trim(),
        String(payload.receivingOperator || '').trim(),
        summary,
        totalMaterialCost,
        staffSession.fullName,
        staffSession.role,
        'Pending Approval',
        '',
        '',
        String(payload.notes || '').trim(),
        JSON.stringify(verifiedIngredients),
      ]);

      logAudit_(staffSession.fullName, staffSession.role, 'PREMIX_ISSUE_REQUEST', `${issueId} [${issueMode}]: ${batchName} -> ${payload.productionShift || 'Production'} (NGN ${totalMaterialCost})`);
      return jsonOut_({ status: 'success', issueId, totalMaterialCost });
    }

    // --- 8K. APPROVE OR REJECT PRE-MIX ISSUE TO PRODUCTION (DISPATCH / PRODUCTION SUPERVISOR OR ADMIN) ---
    if (action === 'approve_premix_issue') {
      if (['Admin', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Dispatch/Production Supervisor or Admin can approve Pre-Mix issues to Production.' });
      }
      const decision = String(payload.decision || ''); // 'Approved' | 'Rejected'
      if (decision !== 'Approved' && decision !== 'Rejected') {
        return jsonOut_({ status: 'error', message: 'Decision must be Approved or Rejected.' });
      }

      const issSheet = getPreMixIssuesSheet_();
      const lr = issSheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Pre-Mix issue record not found.' });
      const ids = issSheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.issueId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Pre-Mix Issue ID not found.' });

      const iss = rowToPreMixIssue_(issSheet.getRange(targetRow, 1, 1, PREMIX_ISSUE_HEADERS.length).getValues()[0]);
      if (iss.approvalStatus !== 'Pending Approval') {
        return jsonOut_({ status: 'error', message: `Pre-Mix issue ${iss.issueId} is already ${iss.approvalStatus}.` });
      }
      if (staffSession.role !== 'Admin' && iss.preparedBy === staffSession.fullName) {
        return jsonOut_({ status: 'error', message: 'Separation of duties: You cannot approve a Pre-Mix issue you prepared yourself.' });
      }

      const approverLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      const note = String(payload.note || '').trim();
      const mergedNotes = note ? (iss.notes ? `${iss.notes} | ${decision}: ${note}` : `${decision}: ${note}`) : iss.notes;

      if (decision === 'Rejected') {
        issSheet.getRange(targetRow, 15, 1, 4).setValues([['Rejected', approverLabel, nowIso, mergedNotes]]);
        logAudit_(staffSession.fullName, staffSession.role, 'PREMIX_ISSUE_REJECTED', `${iss.issueId} (${iss.batchName})${note ? ': ' + note : ''}`);
        return jsonOut_({ status: 'success' });
      }

      // Verify & atomically deduct all ingredients from PreMix_Stock
      const stSheet = getPreMixStockSheet_();
      const stLr = stSheet.getLastRow();
      const stRows = stLr > 1 ? stSheet.getRange(2, 1, stLr - 1, PREMIX_STOCK_HEADERS.length).getValues() : [];
      const rowLookup = {};
      stRows.forEach((r, idx) => {
        const s = rowToPreMixStock_(r);
        rowLookup[s.materialId] = { rowNum: idx + 2, stock: s };
      });

      for (let i = 0; i < iss.ingredients.length; i++) {
        const ing = iss.ingredients[i];
        const entry = rowLookup[ing.materialId];
        if (!entry) {
          return jsonOut_({ status: 'error', message: `Material ${ing.materialName} not found in PreMix_Stock.` });
        }
        if (Number(ing.qty) > entry.stock.currentStock) {
          return jsonOut_({ status: 'error', message: `Cannot approve: insufficient Pre-Mix stock for ${ing.materialName}. Available: ${entry.stock.currentStock} ${ing.unit}, Needed: ${ing.qty}.` });
        }
      }

      iss.ingredients.forEach(ing => {
        const entry = rowLookup[ing.materialId];
        const cur = entry.stock;
        const nextIssued = cur.totalIssued + Number(ing.qty);
        const nextStock = cur.currentStock - Number(ing.qty);
        const nextVal = nextStock * cur.unitCost;
        stSheet.getRange(entry.rowNum, 5, 1, 6).setValues([[cur.totalReceived, nextIssued, nextStock, cur.unitCost, nextVal, nowIso]]);
        cur.totalIssued = nextIssued;
        cur.currentStock = nextStock;
      });

      issSheet.getRange(targetRow, 15, 1, 4).setValues([['Issued to Production', approverLabel, nowIso, mergedNotes]]);
      createMixingIncomingFromPreMix_(iss, approverLabel);
      logAudit_(staffSession.fullName, staffSession.role, 'PREMIX_ISSUE_APPROVED', `${iss.issueId}: Issued "${iss.batchName}" to ${iss.productionShift || 'Production'} / Mixing Unit (Cost: NGN ${iss.totalMaterialCost})`);
      return jsonOut_({ status: 'success' });
    }

    // --- 8L. BAKERS MODULE: RECORD SUCCESSFUL BAKED PRODUCTS BATCH ---
    if (action === 'create_baking_batch') {
      if (['Admin', 'Baker', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Bakers, Dispatch Supervisors, or Admin can record baked product batches.' });
      }
      const liveProducts = readProductsList_();
      const prodMap = {};
      liveProducts.forEach(p => { prodMap[p.id] = p; });

      const verifiedItems = [];
      let totalSuccessful = 0;
      let totalRejected = 0;
      let totalCrates = 0;
      let wholesaleValue = 0;

      (payload.items || []).forEach(it => {
        const prod = prodMap[it.id];
        const goodQty = Math.max(0, parseInt(it.successfulQty, 10) || 0);
        const rejQty = Math.max(0, parseInt(it.rejectedQty, 10) || 0);
        const crates = Math.max(0, Number(it.crates || 0));
        if (prod && prod.active && (goodQty > 0 || rejQty > 0)) {
          const lineValue = goodQty * prod.price;
          verifiedItems.push({
            id: prod.id,
            name: prod.name,
            unit: prod.unit || 'loaf',
            price: prod.price,
            successfulQty: goodQty,
            rejectedQty: rejQty,
            crates: crates,
            lineValue: lineValue,
          });
          totalSuccessful += goodQty;
          totalRejected += rejQty;
          totalCrates += crates;
          wholesaleValue += lineValue;
        }
      });

      if (totalSuccessful <= 0) {
        return jsonOut_({ status: 'error', message: 'Record at least one successful baked product quantity greater than zero.' });
      }

      const totalProduced = totalSuccessful + totalRejected;
      const yieldRate = totalProduced > 0 ? Math.round((totalSuccessful / totalProduced) * 1000) / 10 : 100;
      const businessDate = String(payload.businessDate || '').trim() || new Date().toISOString().slice(0, 10);
      const batchId = String(payload.batchId || '').trim() || ('BAK-' + businessDate.replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900));
      const leadBaker = staffSession.role === 'Baker'
        ? staffSession.fullName
        : (String(payload.leadBaker || '').trim() || staffSession.fullName);
      const bakerStaffId = staffSession.role === 'Baker' ? staffSession.staffId : (String(payload.bakerStaffId || '').trim() || staffSession.staffId);
      const productionShift = String(payload.productionShift || 'Morning Shift').trim();
      const ovenLine = String(payload.ovenLine || 'Oven 1 (Rotary)').trim();
      const linkedPreMixId = String(payload.linkedPreMixId || '').trim();
      const preMixRef = String(payload.preMixRef || '').trim();
      const summary = verifiedItems.map(i => `${i.name} x${i.successfulQty}${i.rejectedQty > 0 ? ` (${i.rejectedQty} rej)` : ''}`).join('; ');

      getBakingBatchesSheet_().appendRow([
        batchId,
        new Date().toISOString(),
        businessDate,
        productionShift,
        ovenLine,
        leadBaker,
        bakerStaffId,
        linkedPreMixId,
        preMixRef,
        summary,
        totalSuccessful,
        totalRejected,
        yieldRate,
        wholesaleValue,
        totalCrates,
        'Pending Verification',
        '',
        '',
        String(payload.notes || '').trim(),
        JSON.stringify(verifiedItems),
        staffSession.role,
      ]);

      logAudit_(staffSession.fullName, staffSession.role, 'BAKING_BATCH_LOGGED', `${batchId} (${ovenLine} / ${productionShift}): ${totalSuccessful} successful loaves, ${totalRejected} rejected (${yieldRate}% yield, NGN ${wholesaleValue})`);
      return jsonOut_({ status: 'success', batchId, totalSuccessful, totalRejected, yieldRate, wholesaleValue });
    }

    // --- 8M. BAKERS MODULE: VERIFY & HAND OVER SUCCESSFUL BAKED PRODUCTS TO FINISHED STOCK ---
    if (action === 'verify_baking_batch') {
      if (['Admin', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Dispatch/Production Supervisor or Admin can verify baked product handovers.' });
      }
      const decision = String(payload.decision || ''); // 'Verified & Handed Over' | 'Rejected'
      if (decision !== 'Verified & Handed Over' && decision !== 'Rejected') {
        return jsonOut_({ status: 'error', message: 'Decision must be Verified & Handed Over or Rejected.' });
      }

      const sheet = getBakingBatchesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Baking batch not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.batchId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Baking Batch ID not found.' });

      const batch = rowToBakingBatch_(sheet.getRange(targetRow, 1, 1, BAKING_BATCH_HEADERS.length).getValues()[0]);
      if (batch.approvalStatus !== 'Pending Verification') {
        return jsonOut_({ status: 'error', message: `Baking batch ${batch.batchId} is already ${batch.approvalStatus}.` });
      }
      if (staffSession.role !== 'Admin' && batch.leadBaker === staffSession.fullName) {
        return jsonOut_({ status: 'error', message: 'Separation of duties: You cannot verify your own baking batch.' });
      }

      const verifierLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      const note = String(payload.note || '').trim();
      const mergedNotes = note ? (batch.notes ? `${batch.notes} | ${decision}: ${note}` : `${decision}: ${note}`) : batch.notes;

      if (decision === 'Verified & Handed Over') {
        creditFinishedGoodsStock_(batch.items);
        createPackagingIncomingFromBaker_(batch, verifierLabel);
      }

      sheet.getRange(targetRow, 16, 1, 4).setValues([[decision, verifierLabel, nowIso, mergedNotes]]);

      const auditAction = decision === 'Verified & Handed Over' ? 'BAKING_BATCH_VERIFIED' : 'BAKING_BATCH_REJECTED';
      logAudit_(staffSession.fullName, staffSession.role, auditAction, `${batch.batchId} (${batch.leadBaker}): ${batch.totalSuccessful} successful loaves (NGN ${batch.wholesaleValue})${note ? ' — ' + note : ''}`);
      return jsonOut_({ status: 'success' });
    }

    // --- 8N. BAKERS MODULE: RELEASE / DEDUCT FINISHED BAKED STOCK FOR DISPATCH OR SALES ---
    if (action === 'release_finished_stock') {
      if (['Admin', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Dispatch or Admin can release Finished Baked Stock.' });
      }
      const productId = String(payload.productId || '').trim();
      const qty = Math.max(0, parseInt(payload.quantity, 10) || 0);
      const destination = String(payload.destination || 'Dispatch / Sales').trim();
      if (!productId || qty <= 0) {
        return jsonOut_({ status: 'error', message: 'Valid product and positive release quantity are required.' });
      }

      const sheet = getFinishedStockSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Finished Baked Stock is empty.' });
      const rows = sheet.getRange(2, 1, lr - 1, FINISHED_STOCK_HEADERS.length).getValues();
      let targetRow = -1;
      let rec = null;
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i][0]) === productId) {
          targetRow = i + 2;
          rec = rowToFinishedStock_(rows[i]);
          break;
        }
      }
      if (!rec) return jsonOut_({ status: 'error', message: 'Product not found in Finished Baked Stock.' });
      if (qty > rec.currentStock) {
        return jsonOut_({ status: 'error', message: `Insufficient finished stock for ${rec.productName}. Available: ${rec.currentStock} ${rec.unit}.` });
      }

      const nextReleased = rec.totalReleased + qty;
      const nextStock = rec.currentStock - qty;
      const nextVal = nextStock * rec.price;
      const nowIso = new Date().toISOString();

      sheet.getRange(targetRow, 6, 1, 5).setValues([[nextReleased, nextStock, nextVal, rec.lastBakedAt, nowIso]]);
      logAudit_(staffSession.fullName, staffSession.role, 'FINISHED_STOCK_RELEASED', `Released ${qty} ${rec.unit} of ${rec.productName} to ${destination} (Stock: ${rec.currentStock} -> ${nextStock})`);
      return jsonOut_({ status: 'success', currentStock: nextStock });
    }

    // --- 8O. HR: SAVE / ONBOARD / UPDATE EMPLOYEE PROFILE ---
    if (action === 'save_hr_employee') {
      if (['Admin', 'HR'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only HR or Admin can add or update employee records.' });
      }
      const sheet = getHrEmployeesSheet_();
      const lr = sheet.getLastRow();
      const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, HR_EMPLOYEE_HEADERS.length).getValues() : [];
      const emp = payload.employee || {};
      const fullName = String(emp.fullName || '').trim();
      if (!fullName) return jsonOut_({ status: 'error', message: 'Employee full name is required.' });

      let targetRow = -1;
      let existing = null;
      const bioClean = String(emp.biometricId || '').trim();
      for (let i = 0; i < rows.length; i++) {
        if (emp.employeeId && String(rows[i][0]) === String(emp.employeeId)) {
          targetRow = i + 2;
          existing = rowToHrEmployee_(rows[i]);
        } else if (bioClean && String(rows[i][2]).trim().toLowerCase() === bioClean.toLowerCase()) {
          return jsonOut_({ status: 'error', message: `Biometric Machine ID "${bioClean}" is already assigned to ${rows[i][3]} (${rows[i][0]}).` });
        }
      }

      const nowIso = new Date().toISOString();
      const basic = Math.max(0, Number(emp.basicSalary || 0));
      const housing = Math.max(0, Number(emp.housingAllowance || 0));
      const transport = Math.max(0, Number(emp.transportAllowance || 0));
      const other = Math.max(0, Number(emp.otherAllowances || 0));
      const annualLeave = Math.max(0, parseInt(emp.annualLeaveDays, 10) || 15);
      const workShift = String(emp.workShift || 'Morning Shift (07:00 - 15:00)').trim();

      const nokName = String(emp.nokName || '').trim();
      const nokRel = String(emp.nokRelationship || '').trim();
      const nokPhone = String(emp.nokPhone || '').trim();
      const g1Name = String(emp.g1Name || '').trim();
      const g1Rel = String(emp.g1Relationship || '').trim();
      const g1Phone = String(emp.g1Phone || '').trim();

      // Auto-compose legacy Guarantor / Emergency Contact summary if not explicitly supplied
      const summaryParts = [];
      if (g1Name) summaryParts.push(`Guarantor: ${g1Name}${g1Rel ? ' (' + g1Rel + ')' : ''}${g1Phone ? ' ' + g1Phone : ''}`);
      if (nokName) summaryParts.push(`NoK: ${nokName}${nokRel ? ' (' + nokRel + ')' : ''}${nokPhone ? ' ' + nokPhone : ''}`);
      const guarantorSummary = String(emp.guarantorInfo || '').trim() || summaryParts.join(' | ');

      const personalTail = [
        String(emp.gender || '').trim(),
        String(emp.dateOfBirth || '').trim(),
        String(emp.maritalStatus || '').trim(),
        String(emp.nationality || 'Nigerian').trim(),
        String(emp.stateOfOrigin || '').trim(),
        String(emp.lgaOfOrigin || '').trim(),
        String(emp.residentialAddress || '').trim(),
        String(emp.altPhone || '').trim(),
        String(emp.nin || '').trim(),
        String(emp.idType || '').trim(),
        String(emp.idNumber || '').trim(),
        String(emp.bloodGroup || '').trim(),
        String(emp.genotype || '').trim(),
        String(emp.qualification || '').trim(),
        String(emp.taxPensionPin || '').trim(),
        nokName,
        nokRel,
        nokPhone,
        String(emp.nokEmail || '').trim(),
        String(emp.nokAddress || '').trim(),
        g1Name,
        g1Rel,
        g1Phone,
        String(emp.g1Occupation || '').trim(),
        String(emp.g1Address || '').trim(),
        String(emp.g1IdInfo || '').trim(),
        String(emp.g2Name || '').trim(),
        String(emp.g2Relationship || '').trim(),
        String(emp.g2Phone || '').trim(),
        String(emp.g2AddressOccupation || '').trim(),
        existing ? existing.photoUrl : '',
      ];

      if (targetRow > -1) {
        const nextStatus = String(emp.status || existing.status).trim();
        const obJson = Array.isArray(emp.onboardingChecklist)
          ? JSON.stringify(emp.onboardingChecklist)
          : JSON.stringify(existing.onboardingChecklist);
        const offJson = Array.isArray(emp.offboardingChecklist)
          ? JSON.stringify(emp.offboardingChecklist)
          : JSON.stringify(existing.offboardingChecklist);

        const updateVals = [
          String(emp.staffId || '').trim(),
          bioClean,
          fullName,
          String(emp.department || existing.department).trim(),
          String(emp.jobTitle || '').trim(),
          String(emp.employmentType || existing.employmentType).trim(),
          String(emp.phone || '').trim(),
          String(emp.email || '').trim(),
          String(emp.hireDate || existing.hireDate).trim(),
          workShift,
          basic,
          housing,
          transport,
          other,
          String(emp.bankName || '').trim(),
          String(emp.accountNumber || '').trim(),
          String(emp.accountName || fullName).trim(),
          guarantorSummary,
          annualLeave,
          nextStatus,
          obJson,
          offJson,
          existing.exitDate,
          existing.exitReason,
          String(emp.notes || '').trim(),
          existing.createdAt || nowIso,
          nowIso,
        ].concat(personalTail);

        sheet.getRange(targetRow, 2, 1, HR_EMPLOYEE_HEADERS.length - 1).setValues([updateVals]);
        logAudit_(staffSession.fullName, staffSession.role, 'HR_EMPLOYEE_UPDATED', `${existing.employeeId} (${fullName} — ${emp.department || existing.department})`);
        return jsonOut_({ status: 'success', employeeId: existing.employeeId });
      } else {
        const newId = 'EMP-' + String(lr).padStart(3, '0');
        const initStatus = String(emp.status || 'Onboarding').trim();
        const obChecklist = DEFAULT_ONBOARDING_CHECKLIST.map(c => ({
          key: c.key,
          label: c.label,
          done: (c.key === 'biometric_enrolled' && Boolean(bioClean)) || (c.key === 'portal_credentials' && Boolean(emp.staffId)) || (c.key === 'bank_verified' && Boolean(emp.accountNumber)),
        }));
        const offChecklist = DEFAULT_OFFBOARDING_CHECKLIST.map(c => ({ key: c.key, label: c.label, done: false }));

        sheet.appendRow([
          newId,
          String(emp.staffId || '').trim(),
          bioClean,
          fullName,
          String(emp.department || 'Production / Baking').trim(),
          String(emp.jobTitle || '').trim(),
          String(emp.employmentType || 'Full-Time').trim(),
          String(emp.phone || '').trim(),
          String(emp.email || '').trim(),
          String(emp.hireDate || nowIso.slice(0, 10)).trim(),
          workShift,
          basic,
          housing,
          transport,
          other,
          String(emp.bankName || '').trim(),
          String(emp.accountNumber || '').trim(),
          String(emp.accountName || fullName).trim(),
          guarantorSummary,
          annualLeave,
          initStatus,
          JSON.stringify(obChecklist),
          JSON.stringify(offChecklist),
          '',
          '',
          String(emp.notes || '').trim(),
          nowIso,
          nowIso,
        ].concat(personalTail));
        logAudit_(staffSession.fullName, staffSession.role, 'HR_EMPLOYEE_ONBOARDED', `Added ${newId}: ${fullName} (${emp.jobTitle || 'Staff'}, ${emp.department || 'Production'})`);
        return jsonOut_({ status: 'success', employeeId: newId });
      }
    }


    // --- 8O2. HR: REAL-LIFE STAFF PHOTO CAPTURE (HR & ADMIN) ---
    if (action === 'save_hr_staff_photo') {
      if (['Admin', 'HR'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only HR or Super Admin can capture and archive staff photos.' });
      }
      const photoBase64 = String(payload.photoBase64 || '').trim();
      if (!photoBase64) return jsonOut_({ status: 'error', message: 'No photo image data received. Please capture or upload a photo first.' });

      let employeeId = String(payload.employeeId || '').trim().toUpperCase();
      let staffId = String(payload.staffId || '').trim();
      let fullName = String(payload.fullName || '').trim();
      let department = String(payload.department || '').trim();
      let jobTitle = String(payload.jobTitle || '').trim();

      const empSheet = getHrEmployeesSheet_();
      const empLr = empSheet.getLastRow();
      let empRowNum = -1;
      let empExisting = null;
      if (employeeId && empLr > 1) {
        const empRows = empSheet.getRange(2, 1, empLr - 1, HR_EMPLOYEE_HEADERS.length).getValues();
        for (let i = 0; i < empRows.length; i++) {
          if (String(empRows[i][0]).trim().toUpperCase() === employeeId) {
            empRowNum = i + 2;
            empExisting = rowToHrEmployee_(empRows[i]);
            break;
          }
        }
      }
      if (empExisting) {
        if (!staffId) staffId = empExisting.staffId;
        if (!fullName) fullName = empExisting.fullName;
        if (!department) department = empExisting.department;
        if (!jobTitle) jobTitle = empExisting.jobTitle;
      }
      if (!fullName) {
        return jsonOut_({ status: 'error', message: 'Select an employee or enter the Staff Full Name.' });
      }

      const photoType = String(payload.photoType || 'Staff ID / Passport Portrait').trim();
      const locationTag = String(payload.locationTag || '').trim();
      const notes = String(payload.notes || '').trim();
      const nowIso = new Date().toISOString();
      const photoId = 'SPH-' + nowIso.slice(0, 10).replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);

      const saved = saveStaffPhotoToDrive_(
        photoBase64,
        payload.photoMimeType || 'image/jpeg',
        payload.photoName || `${employeeId || 'staff'}_${photoType.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.jpg`,
        photoId
      );

      const rowData = [
        photoId, nowIso, employeeId, staffId, fullName, department, jobTitle,
        photoType, saved.viewUrl, saved.thumbUrl, locationTag,
        staffSession.fullName, staffSession.role, notes
      ];
      getHrPhotosSheet_().appendRow(rowData);

      // Sync primary portrait thumbnail onto HR_Employees (col 59)
      const setPrimary = payload.setAsPrimary !== false && (photoType === 'Staff ID / Passport Portrait' || (empExisting && !empExisting.photoUrl));
      if (empRowNum > -1 && (payload.setAsPrimary === true || setPrimary)) {
        empSheet.getRange(empRowNum, 59).setValue(saved.thumbUrl || saved.viewUrl);
      }

      logAudit_(staffSession.fullName, staffSession.role, 'HR_STAFF_PHOTO_CAPTURED', `${photoId} [${photoType}] for ${employeeId || 'New Hire'} (${fullName})`);
      return jsonOut_({
        status: 'success',
        photo: rowToHrPhoto_(rowData),
      });
    }

    // --- 8P. HR: ONBOARDING / OFF-BOARDING CHECKLIST & LIFECYCLE TRANSITIONS ---
    if (action === 'update_hr_employee_lifecycle') {
      if (['Admin', 'HR'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only HR or Admin can manage onboarding and off-boarding workflows.' });
      }
      const empId = String(payload.employeeId || '').trim();
      const op = String(payload.operation || '');
      const sheet = getHrEmployeesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Employee not found.' });
      const rows = sheet.getRange(2, 1, lr - 1, HR_EMPLOYEE_HEADERS.length).getValues();
      let targetRow = -1;
      let emp = null;
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i][0]) === empId) { targetRow = i + 2; emp = rowToHrEmployee_(rows[i]); break; }
      }
      if (!emp) return jsonOut_({ status: 'error', message: 'Employee ID not found.' });

      const nowIso = new Date().toISOString();

      if (op === 'update_checklists') {
        const nextOb = Array.isArray(payload.onboardingChecklist) ? payload.onboardingChecklist : emp.onboardingChecklist;
        const nextOff = Array.isArray(payload.offboardingChecklist) ? payload.offboardingChecklist : emp.offboardingChecklist;
        sheet.getRange(targetRow, 22, 1, 2).setValues([[JSON.stringify(nextOb), JSON.stringify(nextOff)]]);
        sheet.getRange(targetRow, 28).setValue(nowIso);
        logAudit_(staffSession.fullName, staffSession.role, 'HR_CHECKLIST_UPDATED', `${emp.employeeId} (${emp.fullName})`);
        return jsonOut_({ status: 'success' });
      }

      if (op === 'complete_onboarding') {
        const completedOb = (Array.isArray(payload.onboardingChecklist) ? payload.onboardingChecklist : emp.onboardingChecklist)
          .map(c => ({ key: c.key, label: c.label, done: true }));
        sheet.getRange(targetRow, 21, 1, 2).setValues([['Active', JSON.stringify(completedOb)]]);
        sheet.getRange(targetRow, 28).setValue(nowIso);
        logAudit_(staffSession.fullName, staffSession.role, 'HR_ONBOARDING_COMPLETED', `${emp.employeeId} (${emp.fullName}) activated`);
        return jsonOut_({ status: 'success' });
      }

      if (op === 'initiate_offboarding') {
        const exitDate = String(payload.exitDate || nowIso.slice(0, 10)).trim();
        const exitReason = String(payload.exitReason || 'Resignation').trim();
        sheet.getRange(targetRow, 21).setValue('Offboarding');
        sheet.getRange(targetRow, 24, 1, 2).setValues([[exitDate, exitReason]]);
        sheet.getRange(targetRow, 28).setValue(nowIso);
        logAudit_(staffSession.fullName, staffSession.role, 'HR_OFFBOARDING_INITIATED', `${emp.employeeId} (${emp.fullName}) — Exit Date: ${exitDate}, Reason: ${exitReason}`);
        return jsonOut_({ status: 'success' });
      }

      if (op === 'finalize_offboarding') {
        // Check for unpaid staff loans unless Admin explicitly overrides
        const lnSheet = getHrLoansSheet_();
        const lnLr = lnSheet.getLastRow();
        let unpaidLoanTotal = 0;
        if (lnLr > 1) {
          lnSheet.getRange(2, 1, lnLr - 1, HR_LOAN_HEADERS.length).getValues().map(rowToHrLoan_).forEach(l => {
            if (l.employeeId === emp.employeeId && l.approvalStatus === 'Approved & Disbursed' && l.outstandingBalance > 0) {
              unpaidLoanTotal += l.outstandingBalance;
            }
          });
        }
        if (unpaidLoanTotal > 0 && !payload.overrideUnpaidLoan) {
          return jsonOut_({ status: 'error', message: `Employee still has NGN ${unpaidLoanTotal.toLocaleString()} in unpaid staff loan balance. Settle loan or confirm override.` });
        }

        const finalOff = (Array.isArray(payload.offboardingChecklist) ? payload.offboardingChecklist : emp.offboardingChecklist)
          .map(c => ({ key: c.key, label: c.label, done: true }));
        const exitDate = String(payload.exitDate || emp.exitDate || nowIso.slice(0, 10)).trim();
        const exitReason = String(payload.exitReason || emp.exitReason || 'Exited').trim();

        sheet.getRange(targetRow, 21).setValue('Exited');
        sheet.getRange(targetRow, 23, 1, 3).setValues([[JSON.stringify(finalOff), exitDate, exitReason]]);
        sheet.getRange(targetRow, 28).setValue(nowIso);

        // Automatically disable linked Staff_Users login & revoke active session tokens
        let disabledStaffNote = '';
        if (emp.staffId) {
          const stSheet = getStaffSheet_();
          const sLr = stSheet.getLastRow();
          if (sLr > 1) {
            const sRows = stSheet.getRange(2, 1, sLr - 1, STAFF_HEADERS.length).getValues();
            for (let i = 0; i < sRows.length; i++) {
              if (String(sRows[i][0]) === emp.staffId && String(sRows[i][0]) !== staffSession.staffId) {
                stSheet.getRange(i + 2, 6).setValue('Disabled');
                revokeStaffSessions_(emp.staffId);
                disabledStaffNote = ` + Disabled portal account ${emp.staffId}`;
                break;
              }
            }
          }
        }

        logAudit_(staffSession.fullName, staffSession.role, 'HR_OFFBOARDING_FINALIZED', `${emp.employeeId} (${emp.fullName}) Exited (${exitReason})${disabledStaffNote}`);
        return jsonOut_({ status: 'success', disabledStaffAccount: Boolean(disabledStaffNote) });
      }

      if (op === 'reactivate') {
        if (staffSession.role !== 'Admin') {
          return jsonOut_({ status: 'error', message: 'Only Super Admin can reactivate an exited employee.' });
        }
        sheet.getRange(targetRow, 21).setValue('Active');
        sheet.getRange(targetRow, 28).setValue(nowIso);
        logAudit_(staffSession.fullName, 'Admin', 'HR_EMPLOYEE_REACTIVATED', `${emp.employeeId} (${emp.fullName})`);
        return jsonOut_({ status: 'success' });
      }

      return jsonOut_({ status: 'error', message: 'Unknown lifecycle operation: ' + op });
    }

    // --- 8Q. HR: ATTENDANCE MACHINE IMPORT & MANUAL LOGGING ---
    if (action === 'import_hr_attendance') {
      if (['Admin', 'HR'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only HR or Admin can log or import attendance machine records.' });
      }
      const records = Array.isArray(payload.records) ? payload.records : [];
      if (records.length === 0) {
        return jsonOut_({ status: 'error', message: 'No attendance records provided.' });
      }

      const settingsMap = readSettingsMap_();
      const graceMins = Number(settingsMap.hrLateGraceMins || 15);
      const eSheet = getHrEmployeesSheet_();
      const eLr = eSheet.getLastRow();
      const emps = eLr > 1 ? eSheet.getRange(2, 1, eLr - 1, HR_EMPLOYEE_HEADERS.length).getValues().map(rowToHrEmployee_) : [];
      const byEmp = {};
      const byBio = {};
      const byName = {};
      emps.forEach(e => {
        byEmp[e.employeeId.toLowerCase()] = e;
        if (e.biometricId) byBio[e.biometricId.toLowerCase()] = e;
        byName[e.fullName.toLowerCase()] = e;
      });

      const aSheet = getHrAttendanceSheet_();
      const aLr = aSheet.getLastRow();
      const aRows = aLr > 1 ? aSheet.getRange(2, 1, aLr - 1, HR_ATTENDANCE_HEADERS.length).getValues() : [];
      const existingMap = {};
      aRows.forEach((r, idx) => {
        existingMap[String(r[3]) + '|' + String(r[2])] = { rowNum: idx + 2, rec: rowToHrAttendance_(r) };
      });

      let saved = 0;
      let updated = 0;
      const unmatchedList = [];
      const newRowsToAppend = [];

      records.forEach(r => {
        const emp =
          (r.employeeId && byEmp[String(r.employeeId).trim().toLowerCase()]) ||
          (r.biometricId && byBio[String(r.biometricId).trim().toLowerCase()]) ||
          (r.employeeName && byName[String(r.employeeName).trim().toLowerCase()]) ||
          null;
        if (!emp) {
          unmatchedList.push(String(r.biometricId || r.employeeId || r.employeeName || 'Unknown'));
          return;
        }
        const attDate = String(r.attendanceDate || '').trim();
        if (!attDate) return;

        const cIn = String(r.clockIn || '').trim();
        const cOut = String(r.clockOut || '').trim();
        const explicitStatus = String(r.status || 'Auto').trim();
        const sourceDevice = String(r.sourceDevice || payload.sourceDevice || 'Biometric Import').trim();
        const notes = String(r.notes || '').trim();
        const metrics = computeAttendanceMetrics_(emp.workShift, cIn, cOut, explicitStatus, graceMins);
        const key = emp.employeeId + '|' + attDate;
        const found = existingMap[key];

        if (found) {
          aSheet.getRange(found.rowNum, 8, 1, 9).setValues([[
            emp.workShift, cIn, cOut, metrics.hoursWorked, metrics.lateMinutes,
            metrics.overtimeHours, metrics.status, sourceDevice, notes || found.rec.notes
          ]]);
          updated++;
        } else {
          const logId = 'ATT-' + attDate.replace(/-/g, '') + '-' + Math.floor(1000 + Math.random() * 9000);
          const rowArr = [
            logId, new Date().toISOString(), attDate, emp.employeeId, emp.fullName,
            emp.department, emp.biometricId, emp.workShift, cIn, cOut,
            metrics.hoursWorked, metrics.lateMinutes, metrics.overtimeHours,
            metrics.status, sourceDevice, notes
          ];
          newRowsToAppend.push(rowArr);
          existingMap[key] = { rowNum: -1, rec: rowToHrAttendance_(rowArr) };
          saved++;
        }
      });

      if (newRowsToAppend.length > 0) {
        aSheet.getRange(aSheet.getLastRow() + 1, 1, newRowsToAppend.length, HR_ATTENDANCE_HEADERS.length).setValues(newRowsToAppend);
      }

      logAudit_(staffSession.fullName, staffSession.role, 'HR_ATTENDANCE_IMPORT', `Imported ${saved} new + ${updated} updated attendance row(s), ${unmatchedList.length} unmatched`);
      return jsonOut_({ status: 'success', saved, updated, unmatchedCount: unmatchedList.length, unmatchedSample: unmatchedList.slice(0, 10) });
    }

    // --- 8R. HR: CREATE LEAVE REQUEST (SELF-SERVICE OR HR/ADMIN ON BEHALF) ---
    if (action === 'create_hr_leave') {
      const eSheet = getHrEmployeesSheet_();
      const eLr = eSheet.getLastRow();
      const emps = eLr > 1 ? eSheet.getRange(2, 1, eLr - 1, HR_EMPLOYEE_HEADERS.length).getValues().map(rowToHrEmployee_) : [];
      const isHrOrAdmin = ['Admin', 'HR'].indexOf(staffSession.role) > -1;
      let emp = null;

      if (isHrOrAdmin && payload.employeeId) {
        emp = emps.find(x => x.employeeId === String(payload.employeeId).trim()) || null;
      } else {
        const myName = String(staffSession.fullName || '').trim().toLowerCase();
        emp = emps.find(x => (x.staffId && x.staffId === staffSession.staffId) || x.fullName.trim().toLowerCase() === myName) || null;
      }
      if (!emp) {
        return jsonOut_({ status: 'error', message: 'No linked HR Employee profile found. Ask HR to link your Staff Account in HR Directory.' });
      }

      const leaveType = String(payload.leaveType || 'Annual Leave').trim();
      const startDate = String(payload.startDate || '').trim();
      const endDate = String(payload.endDate || '').trim();
      if (!startDate || !endDate || endDate < startDate) {
        return jsonOut_({ status: 'error', message: 'Valid Start Date and End Date (on or after Start Date) are required.' });
      }
      const sD = new Date(startDate + 'T00:00:00Z');
      const eD = new Date(endDate + 'T00:00:00Z');
      const daysRequested = Math.max(1, parseInt(payload.daysRequested, 10) || (Math.floor((eD.getTime() - sD.getTime()) / 86400000) + 1));
      const paidType = leaveType === 'Unpaid Leave' ? 'Unpaid' : 'Paid';

      // Check Annual Leave Balance
      if (leaveType === 'Annual Leave') {
        const lvSheet = getHrLeavesSheet_();
        const lvLr = lvSheet.getLastRow();
        const yrPrefix = startDate.slice(0, 4);
        let usedDays = 0;
        if (lvLr > 1) {
          lvSheet.getRange(2, 1, lvLr - 1, HR_LEAVE_HEADERS.length).getValues().map(rowToHrLeave_).forEach(l => {
            if (l.employeeId === emp.employeeId && l.leaveType === 'Annual Leave' && l.approvalStatus === 'Approved' && String(l.startDate).indexOf(yrPrefix) === 0) {
              usedDays += l.daysRequested;
            }
          });
        }
        const remaining = emp.annualLeaveDays - usedDays;
        if (daysRequested > remaining) {
          return jsonOut_({ status: 'error', message: `Insufficient Annual Leave balance for ${yrPrefix}. Remaining: ${remaining} day(s), Requested: ${daysRequested} day(s).` });
        }
      }

      const leaveId = 'LV-' + startDate.replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);
      getHrLeavesSheet_().appendRow([
        leaveId,
        new Date().toISOString(),
        emp.employeeId,
        emp.fullName,
        emp.department,
        leaveType,
        startDate,
        endDate,
        daysRequested,
        paidType,
        String(payload.reliefOfficer || '').trim(),
        String(payload.reason || '').trim(),
        'Pending Approval',
        '',
        '',
        '',
      ]);

      logAudit_(staffSession.fullName, staffSession.role, 'HR_LEAVE_REQUESTED', `${leaveId}: ${emp.fullName} — ${leaveType} (${daysRequested}d: ${startDate} to ${endDate})`);
      return jsonOut_({ status: 'success', leaveId });
    }

    // --- 8S. HR: APPROVE / REJECT LEAVE REQUEST ---
    if (action === 'review_hr_leave') {
      if (['Admin', 'HR'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only HR or Admin can approve or reject leave requests.' });
      }
      const decision = String(payload.decision || '');
      if (decision !== 'Approved' && decision !== 'Rejected') {
        return jsonOut_({ status: 'error', message: 'Decision must be Approved or Rejected.' });
      }
      const sheet = getHrLeavesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Leave request not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.leaveId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Leave ID not found.' });

      const lv = rowToHrLeave_(sheet.getRange(targetRow, 1, 1, HR_LEAVE_HEADERS.length).getValues()[0]);
      if (lv.approvalStatus !== 'Pending Approval') {
        return jsonOut_({ status: 'error', message: `Leave ${lv.leaveId} is already ${lv.approvalStatus}.` });
      }
      if (staffSession.role !== 'Admin' && lv.employeeName.toLowerCase() === staffSession.fullName.toLowerCase()) {
        return jsonOut_({ status: 'error', message: 'Separation of duties: You cannot approve your own leave request.' });
      }

      const reviewerLabel = `${staffSession.fullName} (${staffSession.role})`;
      sheet.getRange(targetRow, 13, 1, 4).setValues([[decision, reviewerLabel, new Date().toISOString(), String(payload.note || '').trim()]]);
      logAudit_(staffSession.fullName, staffSession.role, decision === 'Approved' ? 'HR_LEAVE_APPROVED' : 'HR_LEAVE_REJECTED', `${lv.leaveId} (${lv.employeeName} — ${lv.leaveType}, ${lv.daysRequested}d)`);
      return jsonOut_({ status: 'success' });
    }

    // --- 8T. HR: CREATE STAFF LOAN / SALARY ADVANCE APPLICATION ---
    if (action === 'create_hr_loan') {
      const eSheet = getHrEmployeesSheet_();
      const eLr = eSheet.getLastRow();
      const emps = eLr > 1 ? eSheet.getRange(2, 1, eLr - 1, HR_EMPLOYEE_HEADERS.length).getValues().map(rowToHrEmployee_) : [];
      const isHrOrAdmin = ['Admin', 'HR'].indexOf(staffSession.role) > -1;
      let emp = null;

      if (isHrOrAdmin && payload.employeeId) {
        emp = emps.find(x => x.employeeId === String(payload.employeeId).trim()) || null;
      } else {
        const myName = String(staffSession.fullName || '').trim().toLowerCase();
        emp = emps.find(x => (x.staffId && x.staffId === staffSession.staffId) || x.fullName.trim().toLowerCase() === myName) || null;
      }
      if (!emp) {
        return jsonOut_({ status: 'error', message: 'No linked HR Employee profile found. Ask HR to link your Staff Account first.' });
      }
      if (emp.status !== 'Active') {
        return jsonOut_({ status: 'error', message: `Only Active employees can request a staff loan (Current status: ${emp.status}).` });
      }

      const principal = Number(payload.principal || 0);
      const interestRate = Math.max(0, Number(payload.interestRate || 0));
      const tenorMonths = Math.max(1, parseInt(payload.tenorMonths, 10) || 1);
      if (!(principal > 0)) {
        return jsonOut_({ status: 'error', message: 'Loan principal amount must be greater than zero.' });
      }
      const totalPayable = Math.round(principal * (1 + interestRate / 100));
      const monthlyDeduction = Math.ceil(totalPayable / tenorMonths);
      const startMonth = String(payload.startMonth || new Date().toISOString().slice(0, 7)).trim();
      const loanType = String(payload.loanType || 'Salary Advance').trim();
      const loanId = 'LN-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);

      getHrLoansSheet_().appendRow([
        loanId,
        new Date().toISOString(),
        emp.employeeId,
        emp.fullName,
        emp.department,
        loanType,
        principal,
        interestRate,
        totalPayable,
        tenorMonths,
        monthlyDeduction,
        0,
        totalPayable,
        startMonth,
        String(payload.purpose || '').trim(),
        'Pending L1 (HR)',
        '',
        '',
        '',
        '[]',
        String(payload.notes || '').trim(),
      ]);

      logAudit_(staffSession.fullName, staffSession.role, 'HR_LOAN_REQUESTED', `${loanId}: ${emp.fullName} — ${loanType} NGN ${principal} (${tenorMonths} mo @ NGN ${monthlyDeduction}/mo)`);
      return jsonOut_({ status: 'success', loanId, totalPayable, monthlyDeduction });
    }

    // --- 8U. HR: 2-LEVEL STAFF LOAN APPROVAL (L1 HR / L2 ACCOUNTS DISBURSE) + MANUAL REPAYMENT ---
    if (action === 'approve_hr_loan') {
      const decision = String(payload.decision || ''); // 'l1_approve' | 'l2_disburse' | 'reject' | 'record_repayment'
      if (['l1_approve', 'l2_disburse', 'reject', 'record_repayment'].indexOf(decision) === -1) {
        return jsonOut_({ status: 'error', message: 'Invalid loan decision.' });
      }
      const sheet = getHrLoansSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Loan not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.loanId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Loan ID not found.' });

      const ln = rowToHrLoan_(sheet.getRange(targetRow, 1, 1, HR_LOAN_HEADERS.length).getValues()[0]);
      const actorLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      const note = String(payload.note || '').trim();
      const mergedNote = note ? (ln.notes ? `${ln.notes} | ${note}` : note) : ln.notes;

      if (decision === 'reject') {
        if (['Admin', 'HR', 'Accounts'].indexOf(staffSession.role) === -1) {
          return jsonOut_({ status: 'error', message: 'Only HR, Accounts, or Admin can reject loan applications.' });
        }
        if (ln.approvalStatus === 'Approved & Disbursed' || ln.approvalStatus === 'Paid Off') {
          return jsonOut_({ status: 'error', message: 'Cannot reject an already disbursed loan.' });
        }
        sheet.getRange(targetRow, 16).setValue('Rejected');
        sheet.getRange(targetRow, 21).setValue(mergedNote);
        logAudit_(staffSession.fullName, staffSession.role, 'HR_LOAN_REJECTED', `${ln.loanId} (${ln.employeeName})${note ? ': ' + note : ''}`);
        return jsonOut_({ status: 'success' });
      }

      if (decision === 'l1_approve') {
        if (['Admin', 'HR'].indexOf(staffSession.role) === -1) {
          return jsonOut_({ status: 'error', message: 'Level 1 Loan Approval requires HR or Admin.' });
        }
        if (ln.approvalStatus !== 'Pending L1 (HR)') {
          return jsonOut_({ status: 'error', message: 'Loan is not awaiting Level 1 HR approval.' });
        }
        if (staffSession.role !== 'Admin' && ln.employeeName.toLowerCase() === staffSession.fullName.toLowerCase()) {
          return jsonOut_({ status: 'error', message: 'Separation of duties: You cannot approve your own staff loan.' });
        }
        sheet.getRange(targetRow, 16, 1, 2).setValues([['Pending L2 (Accounts)', actorLabel]]);
        sheet.getRange(targetRow, 21).setValue(mergedNote);
        logAudit_(staffSession.fullName, staffSession.role, 'HR_LOAN_L1_APPROVED', `${ln.loanId} (${ln.employeeName} — NGN ${ln.principal})`);
        return jsonOut_({ status: 'success' });
      }

      if (decision === 'l2_disburse') {
        if (['Admin', 'Accounts'].indexOf(staffSession.role) === -1) {
          return jsonOut_({ status: 'error', message: 'Level 2 Loan Disbursement requires Accounts or Admin.' });
        }
        if (ln.approvalStatus !== 'Pending L2 (Accounts)' && !(staffSession.role === 'Admin' && ln.approvalStatus === 'Pending L1 (HR)')) {
          return jsonOut_({ status: 'error', message: 'Loan must be Level 1 HR Approved before Accounts disbursement.' });
        }
        const hrApprover = ln.hrApprovedBy || actorLabel;
        sheet.getRange(targetRow, 16, 1, 4).setValues([['Approved & Disbursed', hrApprover, actorLabel, nowIso]]);
        sheet.getRange(targetRow, 21).setValue(mergedNote);
        if (ln.principal > 0) {
          safeAutoPostGl_({
            entryDate: nowIso.slice(0, 10),
            sourceModule: 'HR_Loan',
            sourceRefId: ln.loanId,
            description: `Staff Loan Disbursed — ${ln.employeeName} (${ln.loanType})`,
            postedBy: staffSession.fullName,
            postedRole: staffSession.role,
            lines: [
              { accountCode: '1120', debit: ln.principal, credit: 0, memo: ln.employeeName },
              { accountCode: '1020', debit: 0, credit: ln.principal, memo: ln.loanId },
            ],
          });
        }
        logAudit_(staffSession.fullName, staffSession.role, 'HR_LOAN_DISBURSED', `${ln.loanId} (${ln.employeeName} — NGN ${ln.principal}, Monthly Ded: NGN ${ln.monthlyDeduction})`);
        return jsonOut_({ status: 'success' });
      }

      if (decision === 'record_repayment') {
        if (['Admin', 'Accounts'].indexOf(staffSession.role) === -1) {
          return jsonOut_({ status: 'error', message: 'Only Accounts or Admin can record direct loan repayments.' });
        }
        if (ln.approvalStatus !== 'Approved & Disbursed' || ln.outstandingBalance <= 0) {
          return jsonOut_({ status: 'error', message: 'Loan is not currently active with an outstanding balance.' });
        }
        const amt = Number(payload.amount || 0);
        if (!(amt > 0)) return jsonOut_({ status: 'error', message: 'Repayment amount must be greater than zero.' });
        applyLoanRepayment_(ln.loanId, amt, `Direct Repayment${note ? ' (' + note + ')' : ''}`, actorLabel);
        logAudit_(staffSession.fullName, staffSession.role, 'HR_LOAN_REPAYMENT', `${ln.loanId} (${ln.employeeName}): Repaid NGN ${amt}`);
        return jsonOut_({ status: 'success' });
      }
    }

    // --- 8V. HR: GENERATE MONTHLY PAYROLL RUN (WITH ATTENDANCE, UNPAID LEAVE & LOAN AUTO-DEDUCTION) ---
    if (action === 'generate_hr_payroll') {
      if (['Admin', 'HR'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only HR or Admin can generate monthly payroll.' });
      }
      const payPeriod = String(payload.payPeriod || '').trim();
      if (!/^\d{4}-\d{2}$/.test(payPeriod)) {
        return jsonOut_({ status: 'error', message: 'Valid Pay Period (YYYY-MM) is required.' });
      }
      const applyPension = Boolean(payload.applyPension);
      const deductAbsentDays = payload.deductAbsentDays !== false;
      const payOvertime = payload.payOvertime !== false;

      const settingsMap = readSettingsMap_();
      const workingDays = Math.max(1, Number(settingsMap.hrWorkingDaysMonth || 26));
      const overtimeRate = Math.max(0, Number(settingsMap.hrOvertimeRatePerHour || 1000));

      const eSheet = getHrEmployeesSheet_();
      const eLr = eSheet.getLastRow();
      const eligibleEmps = eLr > 1
        ? eSheet.getRange(2, 1, eLr - 1, HR_EMPLOYEE_HEADERS.length).getValues().map(rowToHrEmployee_)
            .filter(e => e.status === 'Active' || e.status === 'Offboarding')
        : [];
      if (eligibleEmps.length === 0) {
        return jsonOut_({ status: 'error', message: 'No Active or Offboarding employees found in HR Directory.' });
      }

      const pSheet = getHrPayrollSheet_();
      const pLr = pSheet.getLastRow();
      const existingKeys = {};
      if (pLr > 1) {
        pSheet.getRange(2, 1, pLr - 1, 5).getValues().forEach(r => {
          existingKeys[String(r[2]) + '|' + String(r[3])] = true;
        });
      }

      // Attendance data for this payPeriod
      const aSheet = getHrAttendanceSheet_();
      const aLr = aSheet.getLastRow();
      const attMap = {}; // empId -> { absentDays, overtimeHours }
      if (aLr > 1) {
        aSheet.getRange(2, 1, aLr - 1, HR_ATTENDANCE_HEADERS.length).getValues().map(rowToHrAttendance_).forEach(a => {
          if (String(a.attendanceDate).indexOf(payPeriod) !== 0) return;
          if (!attMap[a.employeeId]) attMap[a.employeeId] = { absentDays: 0, overtimeHours: 0 };
          if (a.status === 'Absent') attMap[a.employeeId].absentDays += 1;
          else if (a.status === 'Half Day') attMap[a.employeeId].absentDays += 0.5;
          attMap[a.employeeId].overtimeHours += Number(a.overtimeHours || 0);
        });
      }

      // Approved Unpaid Leave days overlapping this payPeriod
      const lvSheet = getHrLeavesSheet_();
      const lvLr = lvSheet.getLastRow();
      const unpaidLeaveMap = {};
      if (lvLr > 1) {
        lvSheet.getRange(2, 1, lvLr - 1, HR_LEAVE_HEADERS.length).getValues().map(rowToHrLeave_).forEach(lv => {
          if (lv.approvalStatus === 'Approved' && lv.paidType === 'Unpaid') {
            const d = countOverlapDaysInMonth_(lv.startDate, lv.endDate, payPeriod);
            if (d > 0) unpaidLeaveMap[lv.employeeId] = (unpaidLeaveMap[lv.employeeId] || 0) + d;
          }
        });
      }

      // Active Disbursed Staff Loans due in this payPeriod
      const lnSheet = getHrLoansSheet_();
      const lnLr = lnSheet.getLastRow();
      const loanMap = {}; // empId -> { amount, ids[] }
      if (lnLr > 1) {
        lnSheet.getRange(2, 1, lnLr - 1, HR_LOAN_HEADERS.length).getValues().map(rowToHrLoan_).forEach(ln => {
          if (ln.approvalStatus === 'Approved & Disbursed' && ln.outstandingBalance > 0 && (!ln.startMonth || ln.startMonth <= payPeriod)) {
            if (!loanMap[ln.employeeId]) loanMap[ln.employeeId] = { amount: 0, ids: [] };
            const ded = Math.min(ln.monthlyDeduction, ln.outstandingBalance);
            loanMap[ln.employeeId].amount += ded;
            loanMap[ln.employeeId].ids.push(ln.loanId);
          }
        });
      }

      const nowIso = new Date().toISOString();
      const rowsToAppend = [];
      let skipped = 0;

      eligibleEmps.forEach(emp => {
        if (existingKeys[payPeriod + '|' + emp.employeeId]) { skipped++; return; }
        const att = attMap[emp.employeeId] || { absentDays: 0, overtimeHours: 0 };
        const unpaidDays = unpaidLeaveMap[emp.employeeId] || 0;
        const totalAbsentUnpaid = Math.round((att.absentDays + unpaidDays) * 10) / 10;

        const baseGross = emp.basicSalary + emp.housingAllowance + emp.transportAllowance + emp.otherAllowances;
        const overtimeBonus = payOvertime ? Math.round(att.overtimeHours * overtimeRate) : 0;
        const grossPay = baseGross + overtimeBonus;
        const dailyRate = baseGross / workingDays;
        const attendanceDeduction = deductAbsentDays ? Math.round(totalAbsentUnpaid * dailyRate) : 0;
        const lnInfo = loanMap[emp.employeeId] || { amount: 0, ids: [] };
        const loanDeduction = Math.round(lnInfo.amount);
        const pensionBase = emp.basicSalary + emp.housingAllowance + emp.transportAllowance;
        const pensionDeduction = applyPension ? Math.round(pensionBase * 0.08) : 0;
        const taxPaye = 0;
        const otherDeductions = 0;
        const totalDeductions = attendanceDeduction + loanDeduction + taxPaye + pensionDeduction + otherDeductions;
        const netPay = Math.max(0, grossPay - totalDeductions);

        const bankDetails = [emp.bankName, emp.accountNumber, emp.accountName].filter(Boolean).join(' • ');
        const payrollId = 'PAY-' + payPeriod.replace('-', '') + '-' + emp.employeeId.replace('EMP-', '');

        rowsToAppend.push([
          payrollId, nowIso, payPeriod, emp.employeeId, emp.fullName,
          emp.department, emp.jobTitle, bankDetails,
          emp.basicSalary, emp.housingAllowance, emp.transportAllowance, emp.otherAllowances,
          overtimeBonus, grossPay, totalAbsentUnpaid, attendanceDeduction,
          loanDeduction, lnInfo.ids.join(', '), taxPaye, pensionDeduction,
          otherDeductions, totalDeductions, netPay, 'Draft', '', '', ''
        ]);
      });

      if (rowsToAppend.length > 0) {
        pSheet.getRange(pSheet.getLastRow() + 1, 1, rowsToAppend.length, HR_PAYROLL_HEADERS.length).setValues(rowsToAppend);
      }

      logAudit_(staffSession.fullName, staffSession.role, 'HR_PAYROLL_GENERATED', `Period ${payPeriod}: Generated ${rowsToAppend.length} payslip(s), skipped ${skipped} existing`);
      return jsonOut_({ status: 'success', generated: rowsToAppend.length, skipped });
    }

    // --- 8W. HR: EDIT DRAFT PAYROLL LINE OR APPROVE / MARK PAID (AUTO-CREDITS STAFF LOANS) ---
    if (action === 'update_hr_payroll_line') {
      if (['Admin', 'HR'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only HR or Admin can adjust Draft payroll items.' });
      }
      const pSheet = getHrPayrollSheet_();
      const lr = pSheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Payroll item not found.' });
      const ids = pSheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.payrollId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Payroll ID not found.' });

      const cur = rowToHrPayroll_(pSheet.getRange(targetRow, 1, 1, HR_PAYROLL_HEADERS.length).getValues()[0]);
      if (cur.payrollStatus !== 'Draft') {
        return jsonOut_({ status: 'error', message: 'Only Draft payroll items can be edited.' });
      }

      const overtimeBonus = Math.max(0, Number(payload.overtimeBonus !== undefined ? payload.overtimeBonus : cur.overtimeBonus));
      const attendanceDeduction = Math.max(0, Number(payload.attendanceDeduction !== undefined ? payload.attendanceDeduction : cur.attendanceDeduction));
      const loanDeduction = Math.max(0, Number(payload.loanDeduction !== undefined ? payload.loanDeduction : cur.loanDeduction));
      const taxPaye = Math.max(0, Number(payload.taxPaye !== undefined ? payload.taxPaye : cur.taxPaye));
      const pensionDeduction = Math.max(0, Number(payload.pensionDeduction !== undefined ? payload.pensionDeduction : cur.pensionDeduction));
      const otherDeductions = Math.max(0, Number(payload.otherDeductions !== undefined ? payload.otherDeductions : cur.otherDeductions));

      const grossPay = cur.basicSalary + cur.housingAllowance + cur.transportAllowance + cur.otherAllowances + overtimeBonus;
      const totalDeductions = attendanceDeduction + loanDeduction + taxPaye + pensionDeduction + otherDeductions;
      const netPay = Math.max(0, grossPay - totalDeductions);

      pSheet.getRange(targetRow, 13, 1, 11).setValues([[
        overtimeBonus, grossPay, cur.absentUnpaidDays, attendanceDeduction,
        loanDeduction, cur.linkedLoanIds, taxPaye, pensionDeduction,
        otherDeductions, totalDeductions, netPay
      ]]);

      logAudit_(staffSession.fullName, staffSession.role, 'HR_PAYROLL_EDITED', `${cur.payrollId} (${cur.employeeName}): Net Pay -> NGN ${netPay}`);
      return jsonOut_({ status: 'success', grossPay, totalDeductions, netPay });
    }

    if (action === 'approve_hr_payroll') {
      const decision = String(payload.decision || ''); // 'hr_approve' | 'mark_paid' | 'delete_draft'
      if (['hr_approve', 'mark_paid', 'delete_draft'].indexOf(decision) === -1) {
        return jsonOut_({ status: 'error', message: 'Invalid payroll approval decision.' });
      }
      if ((decision === 'hr_approve' || decision === 'delete_draft') && ['Admin', 'HR'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only HR or Admin can approve or remove Draft payroll entries.' });
      }
      if (decision === 'mark_paid' && ['Admin', 'Accounts'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Accounts or Admin can post & mark payroll as Paid.' });
      }

      const pSheet = getHrPayrollSheet_();
      const lr = pSheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'No payroll records found.' });
      const rows = pSheet.getRange(2, 1, lr - 1, HR_PAYROLL_HEADERS.length).getValues();
      const targetPayrollId = String(payload.payrollId || '').trim();
      const targetPeriod = String(payload.payPeriod || '').trim();

      const actorLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      let updatedCount = 0;

      if (decision === 'delete_draft') {
        for (let i = rows.length - 1; i >= 0; i--) {
          const rec = rowToHrPayroll_(rows[i]);
          const match = (targetPayrollId && rec.payrollId === targetPayrollId) || (!targetPayrollId && targetPeriod && rec.payPeriod === targetPeriod);
          if (match && rec.payrollStatus === 'Draft') {
            pSheet.deleteRow(i + 2);
            updatedCount++;
          }
        }
        logAudit_(staffSession.fullName, staffSession.role, 'HR_PAYROLL_DRAFT_DELETED', `Deleted ${updatedCount} draft payroll row(s)`);
        return jsonOut_({ status: 'success', updatedCount });
      }

      rows.forEach((r, idx) => {
        const rec = rowToHrPayroll_(r);
        const match = (targetPayrollId && rec.payrollId === targetPayrollId) || (!targetPayrollId && targetPeriod && rec.payPeriod === targetPeriod);
        if (!match) return;

        if (decision === 'hr_approve' && rec.payrollStatus === 'Draft') {
          pSheet.getRange(idx + 2, 24, 1, 2).setValues([['HR Approved', actorLabel]]);
          updatedCount++;
        } else if (decision === 'mark_paid' && (rec.payrollStatus === 'HR Approved' || (staffSession.role === 'Admin' && rec.payrollStatus === 'Draft'))) {
          const hrApprover = rec.approvedByHr || actorLabel;
          pSheet.getRange(idx + 2, 24, 1, 4).setValues([['Paid & Posted', hrApprover, actorLabel, nowIso]]);
          // Automatically deduct & credit linked Staff Loan balances!
          if (rec.loanDeduction > 0 && rec.linkedLoanIds) {
            applyLoanRepayment_(rec.linkedLoanIds, rec.loanDeduction, `Payroll Deduction (${rec.payPeriod})`, actorLabel);
          }
          // Auto-post Payroll to General Ledger
          const netSalCost = Math.max(0, rec.grossPay - rec.attendanceDeduction - rec.otherDeductions);
          if (netSalCost > 0) {
            const tpDed = Math.max(0, rec.taxPaye + rec.pensionDeduction);
            const lnDed = Math.max(0, rec.loanDeduction);
            const bankOut = Math.max(0, netSalCost - tpDed - lnDed);
            const pLines = [{ accountCode: '6010', debit: netSalCost, credit: 0, memo: `Payroll ${rec.payPeriod} — ${rec.employeeName}` }];
            if (bankOut > 0) pLines.push({ accountCode: '1020', debit: 0, credit: bankOut, memo: 'Net Salary Paid' });
            if (lnDed > 0) pLines.push({ accountCode: '1120', debit: 0, credit: lnDed, memo: `Loan Recovery ${rec.linkedLoanIds}` });
            if (tpDed > 0) pLines.push({ accountCode: '2030', debit: 0, credit: tpDed, memo: 'PAYE & Pension Withheld' });
            safeAutoPostGl_({
              entryDate: nowIso.slice(0, 10),
              sourceModule: 'HR_Payroll',
              sourceRefId: rec.payrollId,
              description: `Payroll Paid (${rec.payPeriod}) — ${rec.employeeName}`,
              postedBy: staffSession.fullName,
              postedRole: staffSession.role,
              lines: pLines,
            });
          }
          updatedCount++;
        }
      });

      if (updatedCount === 0) {
        return jsonOut_({ status: 'error', message: 'No eligible payroll records found for this action.' });
      }

      const auditCode = decision === 'mark_paid' ? 'HR_PAYROLL_PAID' : 'HR_PAYROLL_APPROVED';
      logAudit_(staffSession.fullName, staffSession.role, auditCode, `${targetPayrollId || targetPeriod}: Updated ${updatedCount} payslip(s)`);
      return jsonOut_({ status: 'success', updatedCount });
    }

    // --- 8X. MIXING UNIT: CONFIRM OR FLAG RECEIPT FROM STORE OR PRE-MIX UNIT ---
    if (action === 'confirm_mixing_receipt') {
      if (['Admin', 'Mixer', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Mixing Unit Operator, Dispatch Supervisor, or Admin can confirm Mixing Unit receipts.' });
      }
      const decision = String(payload.decision || 'Received'); // 'Received' | 'Discrepancy Flagged'
      if (decision !== 'Received' && decision !== 'Discrepancy Flagged') {
        return jsonOut_({ status: 'error', message: 'Decision must be Received or Discrepancy Flagged.' });
      }
      const sheet = getMixingReceivesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Mixing receive record not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.receiveId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Receive ID not found.' });

      const rec = rowToMixingReceive_(sheet.getRange(targetRow, 1, 1, MIXING_RECEIVE_HEADERS.length).getValues()[0]);
      if (rec.receiptStatus === 'Received') {
        return jsonOut_({ status: 'error', message: `Receipt ${rec.receiveId} has already been confirmed into Mixing Unit stock.` });
      }

      const receiverLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      const note = String(payload.note || '').trim();
      const mergedNotes = note ? (rec.notes ? `${rec.notes} | ${note}` : note) : rec.notes;

      if (decision === 'Discrepancy Flagged') {
        sheet.getRange(targetRow, 16, 1, 4).setValues([['Discrepancy Flagged', receiverLabel, nowIso, mergedNotes]]);
        logAudit_(staffSession.fullName, staffSession.role, 'MIXING_RECEIPT_FLAGGED', `${rec.receiveId} [${rec.sourceUnit} ${rec.sourceRefId}] ${rec.itemName}: ${note || 'Discrepancy flagged'}`);
        return jsonOut_({ status: 'success' });
      }

      const qtyConfirmed = payload.qtyConfirmed !== undefined && payload.qtyConfirmed !== ''
        ? Number(payload.qtyConfirmed)
        : rec.qtyIssued;
      if (!(qtyConfirmed > 0)) {
        return jsonOut_({ status: 'error', message: 'Confirmed quantity received must be greater than zero.' });
      }
      const variance = Math.round((rec.qtyIssued - qtyConfirmed) * 1000) / 1000;
      const confirmedVal = Math.round(qtyConfirmed * rec.unitCost * 100) / 100;

      const nextStock = creditMixingStock_(
        rec.itemId, rec.itemName, rec.itemType, rec.sourceUnit, rec.unit, qtyConfirmed, rec.unitCost
      );

      sheet.getRange(targetRow, 11, 1, 9).setValues([[
        qtyConfirmed,
        variance,
        rec.unitCost,
        confirmedVal,
        rec.sourceApprovedBy,
        'Received',
        receiverLabel,
        nowIso,
        mergedNotes,
      ]]);

      logAudit_(staffSession.fullName, staffSession.role, 'MIXING_RECEIPT_CONFIRMED', `${rec.receiveId} [${rec.sourceUnit} ${rec.sourceRefId}]: Confirmed +${qtyConfirmed} ${rec.unit} of ${rec.itemName} (Var: ${variance}, Stock: ${nextStock})`);
      return jsonOut_({ status: 'success', qtyConfirmed, variance, currentMixingStock: nextStock });
    }

    // --- 8Y. MIXING UNIT: RECORD DOUGH MIXING BATCH (COMBINING STORE + PRE-MIX STOCK) ---
    if (action === 'create_mixing_batch') {
      if (['Admin', 'Mixer', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Mixing Unit Operator, Dispatch, or Admin can record dough mixing batches.' });
      }
      const targetProduct = String(payload.targetProduct || '').trim();
      if (!targetProduct) return jsonOut_({ status: 'error', message: 'Target bread / product line is required.' });

      const stSheet = getMixingStockSheet_();
      const stLr = stSheet.getLastRow();
      const stRows = stLr > 1 ? stSheet.getRange(2, 1, stLr - 1, MIXING_STOCK_HEADERS.length).getValues() : [];
      const stockMap = {};
      stRows.forEach(r => {
        const s = rowToMixingStock_(r);
        stockMap[s.itemId] = s;
      });

      const verifiedInputs = [];
      let totalInputCost = 0;
      const incoming = payload.inputs || [];
      for (let i = 0; i < incoming.length; i++) {
        const it = incoming[i];
        const qty = Number(it.qty || 0);
        if (!(qty > 0)) continue;
        const stItem = stockMap[it.itemId];
        if (!stItem) {
          return jsonOut_({ status: 'error', message: `Item ${it.itemId} not found in Mixing Unit Stock.` });
        }
        if (qty > stItem.currentStock) {
          return jsonOut_({ status: 'error', message: `Insufficient Mixing stock for ${stItem.itemName}. Available: ${stItem.currentStock} ${stItem.unit}.` });
        }
        const lineCost = Math.round(qty * stItem.unitCost * 100) / 100;
        totalInputCost += lineCost;
        verifiedInputs.push({
          itemId: stItem.itemId,
          itemName: stItem.itemName,
          itemType: stItem.itemType,
          sourceUnit: stItem.sourceUnit,
          unit: stItem.unit,
          qty: qty,
          unitCost: stItem.unitCost,
          lineCost: lineCost,
        });
      }

      if (verifiedInputs.length === 0) {
        return jsonOut_({ status: 'error', message: 'Select at least one material (from Store or Pre-Mix Unit) to mix into dough.' });
      }

      const businessDate = String(payload.businessDate || '').trim() || new Date().toISOString().slice(0, 10);
      const doughBatchId = String(payload.doughBatchId || '').trim() || ('DGH-' + businessDate.replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900));
      const doughOutputQty = Math.max(0, Number(payload.doughOutputQty || 0));
      if (!(doughOutputQty > 0)) {
        return jsonOut_({ status: 'error', message: 'Dough output quantity must be greater than zero.' });
      }
      const summary = verifiedInputs.map(x => `[${x.sourceUnit === 'Pre-Mix Unit' ? 'Pre-Mix' : 'Store'}] ${x.itemName} x${x.qty} ${x.unit}`).join('; ');

      getMixingBatchesSheet_().appendRow([
        doughBatchId,
        new Date().toISOString(),
        businessDate,
        String(payload.productionShift || 'Morning Shift').trim(),
        String(payload.mixerMachine || 'Spiral Mixer 1 (200kg)').trim(),
        targetProduct,
        doughOutputQty,
        String(payload.doughUnit || 'kg').trim(),
        Math.max(0, parseInt(payload.expectedLoafYield, 10) || 0),
        Math.max(0, Number(payload.mixingTimeMins || 0)),
        Math.max(0, Number(payload.waterQtyLiters || 0)),
        payload.doughTempC !== undefined && payload.doughTempC !== '' ? Number(payload.doughTempC) : '',
        summary,
        Math.round(totalInputCost * 100) / 100,
        staffSession.fullName,
        staffSession.role,
        'Pending Handover',
        '',
        '',
        String(payload.receivingBaker || '').trim(),
        String(payload.notes || '').trim(),
        JSON.stringify(verifiedInputs),
      ]);

      logAudit_(staffSession.fullName, staffSession.role, 'MIXING_BATCH_LOGGED', `${doughBatchId}: ${doughOutputQty} ${payload.doughUnit || 'kg'} dough for ${targetProduct} (Input Cost: NGN ${Math.round(totalInputCost)})`);
      return jsonOut_({ status: 'success', doughBatchId, totalInputCost });
    }

    // --- 8Z. MIXING UNIT: APPROVE / HAND OVER MIXED DOUGH TO BAKERS (DEDUCTS MIXING STOCK) ---
    if (action === 'approve_mixing_batch') {
      if (['Admin', 'Baker', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Bakers, Dispatch Supervisor, or Admin can verify mixed dough handovers.' });
      }
      const decision = String(payload.decision || ''); // 'Handed Over to Bakers' | 'Rejected'
      if (decision !== 'Handed Over to Bakers' && decision !== 'Rejected') {
        return jsonOut_({ status: 'error', message: 'Decision must be Handed Over to Bakers or Rejected.' });
      }

      const sheet = getMixingBatchesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Mixing batch not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.doughBatchId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Dough Batch ID not found.' });

      const batch = rowToMixingBatch_(sheet.getRange(targetRow, 1, 1, MIXING_BATCH_HEADERS.length).getValues()[0]);
      if (batch.approvalStatus !== 'Pending Handover') {
        return jsonOut_({ status: 'error', message: `Dough batch ${batch.doughBatchId} is already ${batch.approvalStatus}.` });
      }
      if (staffSession.role !== 'Admin' && batch.preparedBy === staffSession.fullName) {
        return jsonOut_({ status: 'error', message: 'Separation of duties: You cannot approve a dough batch you prepared yourself.' });
      }

      const verifierLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      const note = String(payload.note || '').trim();
      const mergedNotes = note ? (batch.notes ? `${batch.notes} | ${decision}: ${note}` : `${decision}: ${note}`) : batch.notes;

      if (decision === 'Rejected') {
        sheet.getRange(targetRow, 17, 1, 5).setValues([['Rejected', verifierLabel, nowIso, batch.receivingBaker, mergedNotes]]);
        logAudit_(staffSession.fullName, staffSession.role, 'MIXING_BATCH_REJECTED', `${batch.doughBatchId} (${batch.targetProduct})${note ? ': ' + note : ''}`);
        return jsonOut_({ status: 'success' });
      }

      // Verify & atomically deduct all consumed ingredients from Mixing_Stock
      const stSheet = getMixingStockSheet_();
      const stLr = stSheet.getLastRow();
      const stRows = stLr > 1 ? stSheet.getRange(2, 1, stLr - 1, MIXING_STOCK_HEADERS.length).getValues() : [];
      const rowLookup = {};
      stRows.forEach((r, idx) => {
        const s = rowToMixingStock_(r);
        rowLookup[s.itemId] = { rowNum: idx + 2, stock: s };
      });

      for (let i = 0; i < batch.inputs.length; i++) {
        const inp = batch.inputs[i];
        const entry = rowLookup[inp.itemId];
        if (!entry) {
          return jsonOut_({ status: 'error', message: `Item ${inp.itemName} not found in Mixing_Stock.` });
        }
        if (Number(inp.qty) > entry.stock.currentStock) {
          return jsonOut_({ status: 'error', message: `Cannot approve: insufficient Mixing stock for ${inp.itemName}. Available: ${entry.stock.currentStock} ${inp.unit}, Needed: ${inp.qty}.` });
        }
      }

      batch.inputs.forEach(inp => {
        const entry = rowLookup[inp.itemId];
        const cur = entry.stock;
        const nextUsed = Math.round((cur.totalUsed + Number(inp.qty)) * 1000) / 1000;
        const nextStock = Math.round((cur.currentStock - Number(inp.qty)) * 1000) / 1000;
        const nextVal = Math.round(nextStock * cur.unitCost * 100) / 100;
        stSheet.getRange(entry.rowNum, 6, 1, 6).setValues([[cur.totalReceived, nextUsed, nextStock, cur.unitCost, nextVal, nowIso]]);
        cur.totalUsed = nextUsed;
        cur.currentStock = nextStock;
      });

      const finalReceiver = batch.receivingBaker || (staffSession.role === 'Baker' ? staffSession.fullName : '');
      sheet.getRange(targetRow, 17, 1, 5).setValues([['Handed Over to Bakers', verifierLabel, nowIso, finalReceiver, mergedNotes]]);
      logAudit_(staffSession.fullName, staffSession.role, 'MIXING_BATCH_APPROVED', `${batch.doughBatchId}: Handed over ${batch.doughOutputQty} ${batch.doughUnit} dough for ${batch.targetProduct} (Cost: NGN ${batch.totalInputCost})`);
      return jsonOut_({ status: 'success' });
    }

    // --- 9A. PACKAGING & QA/QC: CREATE STANDALONE RUN OR SUBMIT SORTING & WRAPPING COUNTS ---
    if (action === 'save_packaging_qaqc') {
      if (['Admin', 'Packaging', 'QAQC', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Packaging, QA/QC, Dispatch, or Admin can record sorting and wrapping.' });
      }
      const settingsMap = readSettingsMap_();
      const discPct = Math.max(0, Math.min(90, Number(settingsMap.nonPerfectDiscountPct || 20)));
      const liveProducts = readProductsList_();
      const prodMap = {};
      liveProducts.forEach(p => { prodMap[p.id] = p; });

      const sheet = getPackagingQaqcSheet_();
      const lr = sheet.getLastRow();
      const targetPkgId = String(payload.pkgId || '').trim();
      let targetRow = -1;
      let existing = null;

      if (targetPkgId && lr > 1) {
        const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0]) === targetPkgId) {
            targetRow = i + 2;
            existing = rowToPackagingQaqc_(sheet.getRange(targetRow, 1, 1, PACKAGING_QAQC_HEADERS.length).getValues()[0]);
            break;
          }
        }
        if (!existing) return jsonOut_({ status: 'error', message: 'Packaging record ID not found.' });
        if (existing.qaqcStatus === 'QA/QC Approved & Wrapped') {
          return jsonOut_({ status: 'error', message: `Packaging batch ${existing.pkgId} is already QA/QC Approved & locked.` });
        }
      }

      const incomingItems = Array.isArray(payload.items) ? payload.items : [];
      const cleanedItems = [];
      let totalReceived = 0;
      let totalPerfect = 0;
      let totalNonPerfect = 0;
      let totalDamaged = 0;
      let totalWraps = 0;

      if (existing) {
        const incMap = {};
        incomingItems.forEach(x => { incMap[x.id] = x; });
        existing.items.forEach(orig => {
          const upd = incMap[orig.id] || {};
          const recQty = Number(orig.receivedQty || 0);
          const perf = Math.max(0, parseInt(upd.perfectQty, 10) || 0);
          const nonPerf = Math.max(0, parseInt(upd.nonPerfectQty, 10) || 0);
          const dmg = Math.max(0, parseInt(upd.damagedQty, 10) || 0);
          const wraps = upd.wrapsUsed !== undefined && upd.wrapsUsed !== '' ? Math.max(0, parseInt(upd.wrapsUsed, 10) || 0) : (perf + nonPerf);
          const npPrice = upd.nonPerfectPrice !== undefined && upd.nonPerfectPrice !== ''
            ? Math.max(0, Number(upd.nonPerfectPrice))
            : Number(orig.nonPerfectPrice || Math.round(Number(orig.price || 0) * (1 - discPct / 100)));
          totalReceived += recQty;
          totalPerfect += perf;
          totalNonPerfect += nonPerf;
          totalDamaged += dmg;
          totalWraps += wraps;
          cleanedItems.push({
            id: orig.id,
            name: orig.name,
            unit: orig.unit || 'loaf',
            price: Number(orig.price || 0),
            nonPerfectPrice: npPrice,
            receivedQty: recQty,
            perfectQty: perf,
            nonPerfectQty: nonPerf,
            damagedQty: dmg,
            wrapsUsed: wraps,
            damageReason: String(upd.damageReason || '').trim(),
          });
        });
      } else {
        incomingItems.forEach(upd => {
          const prod = prodMap[upd.id];
          if (!prod) return;
          const perf = Math.max(0, parseInt(upd.perfectQty, 10) || 0);
          const nonPerf = Math.max(0, parseInt(upd.nonPerfectQty, 10) || 0);
          const dmg = Math.max(0, parseInt(upd.damagedQty, 10) || 0);
          const recQty = Math.max(perf + nonPerf + dmg, parseInt(upd.receivedQty, 10) || 0);
          if (recQty <= 0) return;
          const wraps = upd.wrapsUsed !== undefined && upd.wrapsUsed !== '' ? Math.max(0, parseInt(upd.wrapsUsed, 10) || 0) : (perf + nonPerf);
          const npPrice = upd.nonPerfectPrice !== undefined && upd.nonPerfectPrice !== ''
            ? Math.max(0, Number(upd.nonPerfectPrice))
            : Math.round(prod.price * (1 - discPct / 100));
          totalReceived += recQty;
          totalPerfect += perf;
          totalNonPerfect += nonPerf;
          totalDamaged += dmg;
          totalWraps += wraps;
          cleanedItems.push({
            id: prod.id,
            name: prod.name,
            unit: prod.unit || 'loaf',
            price: prod.price,
            nonPerfectPrice: npPrice,
            receivedQty: recQty,
            perfectQty: perf,
            nonPerfectQty: nonPerf,
            damagedQty: dmg,
            wrapsUsed: wraps,
            damageReason: String(upd.damageReason || '').trim(),
          });
        });
      }

      if (cleanedItems.length === 0 || (totalPerfect + totalNonPerfect + totalDamaged) <= 0) {
        return jsonOut_({ status: 'error', message: 'Enter sorted counts for Perfect, Non-Perfect Sellable, or Damaged bread.' });
      }

      const sortingVariance = totalReceived - (totalPerfect + totalNonPerfect + totalDamaged);
      const summary = cleanedItems.map(i => `${i.name}: ${i.perfectQty} Perfect, ${i.nonPerfectQty} Non-Perf, ${i.damagedQty} Dmg`).join('; ');
      const pkgLine = String(payload.packagingLine || (existing && existing.packagingLine) || 'Packaging Line 1 (Wrapping)').trim();
      const qaqcNotes = String(payload.qaqcNotes || '').trim();
      const sortedBy = `${staffSession.fullName} (${staffSession.role})`;
      const autoApprove = Boolean(payload.approveImmediately) && ['Admin', 'QAQC'].indexOf(staffSession.role) > -1;
      const finalStatus = autoApprove ? 'QA/QC Approved & Wrapped' : 'Pending QA/QC Approval';
      const nowIso = new Date().toISOString();

      let pkgRecord;
      if (targetRow > -1) {
        sheet.getRange(targetRow, 8, 1, 14).setValues([[
          totalReceived, totalPerfect, totalNonPerfect, totalDamaged, sortingVariance,
          totalWraps, pkgLine, summary, finalStatus, sortedBy,
          autoApprove ? sortedBy : '', autoApprove ? nowIso : '',
          qaqcNotes || existing.qaqcNotes, JSON.stringify(cleanedItems)
        ]]);
        pkgRecord = rowToPackagingQaqc_(sheet.getRange(targetRow, 1, 1, PACKAGING_QAQC_HEADERS.length).getValues()[0]);
      } else {
        const bDate = String(payload.businessDate || '').trim() || nowIso.slice(0, 10);
        const newPkgId = 'PKG-' + bDate.replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);
        const rowArr = [
          newPkgId, nowIso, bDate, String(payload.bakingBatchId || 'Standalone').trim(),
          String(payload.productionShift || 'Morning Shift').trim(),
          String(payload.ovenLine || '').trim(),
          String(payload.leadBaker || '').trim(),
          totalReceived, totalPerfect, totalNonPerfect, totalDamaged, sortingVariance,
          totalWraps, pkgLine, summary, finalStatus, sortedBy,
          autoApprove ? sortedBy : '', autoApprove ? nowIso : '',
          qaqcNotes, JSON.stringify(cleanedItems)
        ];
        sheet.appendRow(rowArr);
        pkgRecord = rowToPackagingQaqc_(rowArr);
      }

      let fgQueued = 0;
      if (autoApprove) {
        fgQueued = createFgIncomingFromPackaging_(pkgRecord, sortedBy);
      }

      logAudit_(staffSession.fullName, staffSession.role, autoApprove ? 'QAQC_SORTED_AND_APPROVED' : 'PACKAGING_SORTED', `${pkgRecord.pkgId}: ${totalPerfect} Perfect, ${totalNonPerfect} Non-Perf Sellable, ${totalDamaged} Damaged (Wraps: ${totalWraps}${autoApprove ? ', Queued to FG Store: ' + fgQueued : ''})`);
      return jsonOut_({ status: 'success', pkgId: pkgRecord.pkgId, fgQueued });
    }

    // --- 9B. PACKAGING & QA/QC: APPROVE OR REJECT SORTED & WRAPPED BATCH (AUTO-QUEUES PERFECT & NON-PERFECT TO FG STORE) ---
    if (action === 'approve_packaging_qaqc') {
      if (['Admin', 'QAQC'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only QA/QC Inspector or Admin can approve and release wrapped bread to Finished Goods Store.' });
      }
      const decision = String(payload.decision || ''); // 'QA/QC Approved & Wrapped' | 'Rejected'
      if (decision !== 'QA/QC Approved & Wrapped' && decision !== 'Rejected') {
        return jsonOut_({ status: 'error', message: 'Invalid QA/QC decision.' });
      }
      const sheet = getPackagingQaqcSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Packaging record not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.pkgId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Packaging ID not found.' });

      const pkg = rowToPackagingQaqc_(sheet.getRange(targetRow, 1, 1, PACKAGING_QAQC_HEADERS.length).getValues()[0]);
      if (pkg.qaqcStatus !== 'Pending QA/QC Approval') {
        return jsonOut_({ status: 'error', message: `Batch ${pkg.pkgId} is currently "${pkg.qaqcStatus}" and cannot be approved in this state.` });
      }

      const inspectorLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      const note = String(payload.note || '').trim();
      const mergedNotes = note ? (pkg.qaqcNotes ? `${pkg.qaqcNotes} | QA/QC: ${note}` : `QA/QC: ${note}`) : pkg.qaqcNotes;

      let fgQueued = 0;
      if (decision === 'QA/QC Approved & Wrapped') {
        fgQueued = createFgIncomingFromPackaging_(pkg, inspectorLabel);
      }

      sheet.getRange(targetRow, 16).setValue(decision);
      sheet.getRange(targetRow, 18, 1, 3).setValues([[inspectorLabel, nowIso, mergedNotes]]);

      logAudit_(staffSession.fullName, staffSession.role, decision === 'QA/QC Approved & Wrapped' ? 'QAQC_APPROVED_FOR_FG' : 'QAQC_REJECTED', `${pkg.pkgId}: ${pkg.totalPerfect} Perfect + ${pkg.totalNonPerfect} Non-Perf Sellable -> FG Store (${fgQueued} line(s)), ${pkg.totalDamaged} Damaged excluded`);
      return jsonOut_({ status: 'success', fgQueued });
    }

    // --- 9C. FINISHED GOODS STORE: CONFIRM OR FLAG RECEIPT OF PERFECT & NON-PERFECT WRAPPED BREAD ---
    if (action === 'confirm_fg_receipt') {
      if (['Admin', 'FGStore', 'Storekeeper', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Finished Goods Storekeeper, Dispatch, or Admin can confirm FG Store receipts.' });
      }
      const decision = String(payload.decision || 'Received'); // 'Received' | 'Discrepancy Flagged'
      if (decision !== 'Received' && decision !== 'Discrepancy Flagged') {
        return jsonOut_({ status: 'error', message: 'Decision must be Received or Discrepancy Flagged.' });
      }
      const sheet = getFgReceivesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'FG receipt record not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.receiveId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'FG Receive ID not found.' });

      const rec = rowToFgReceive_(sheet.getRange(targetRow, 1, 1, FG_RECEIVE_HEADERS.length).getValues()[0]);
      if (rec.receiptStatus === 'Received') {
        return jsonOut_({ status: 'error', message: `Receipt ${rec.receiveId} has already been confirmed into FG Stock.` });
      }

      const receiverLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      const note = String(payload.note || '').trim();
      const mergedNotes = note ? (rec.notes ? `${rec.notes} | ${note}` : note) : rec.notes;

      if (decision === 'Discrepancy Flagged') {
        sheet.getRange(targetRow, 16, 1, 4).setValues([['Discrepancy Flagged', receiverLabel, nowIso, mergedNotes]]);
        logAudit_(staffSession.fullName, staffSession.role, 'FG_RECEIPT_FLAGGED', `${rec.receiveId} (${rec.productName} - ${rec.grade}): ${note}`);
        return jsonOut_({ status: 'success' });
      }

      const qtyConfirmed = payload.qtyConfirmed !== undefined && payload.qtyConfirmed !== ''
        ? Math.max(0, parseInt(payload.qtyConfirmed, 10) || 0)
        : rec.qtyIssued;
      if (!(qtyConfirmed > 0)) {
        return jsonOut_({ status: 'error', message: 'Confirmed quantity must be greater than zero.' });
      }
      const variance = rec.qtyIssued - qtyConfirmed;
      const confirmedVal = Math.round(qtyConfirmed * rec.unitPrice);

      const nextStock = creditFgStock_(rec.productId, rec.productName, rec.grade, rec.unit, qtyConfirmed, rec.unitPrice);

      sheet.getRange(targetRow, 11, 1, 9).setValues([[
        qtyConfirmed, variance, rec.unitPrice, confirmedVal,
        rec.qaqcApprovedBy, 'Received', receiverLabel, nowIso, mergedNotes
      ]]);

      logAudit_(staffSession.fullName, staffSession.role, 'FG_RECEIPT_CONFIRMED', `${rec.receiveId} (${rec.pkgId}): Accepted +${qtyConfirmed} ${rec.unit} [${rec.grade}] ${rec.productName} (FG Stock: ${nextStock})`);
      return jsonOut_({ status: 'success', qtyConfirmed, variance, currentFgStock: nextStock });
    }

    // --- 9D. FINISHED GOODS STORE: CREATE ISSUE REQUEST TO SALES UNIT ---
    if (action === 'create_fg_issue') {
      if (['Admin', 'FGStore', 'Storekeeper', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Finished Goods Storekeeper, Dispatch, or Admin can issue finished goods to Sales Unit.' });
      }
      const stSheet = getFgStockSheet_();
      const stLr = stSheet.getLastRow();
      const stRows = stLr > 1 ? stSheet.getRange(2, 1, stLr - 1, FG_STOCK_HEADERS.length).getValues() : [];
      const stockMap = {};
      stRows.forEach(r => {
        const s = rowToFgStock_(r);
        stockMap[s.stockKey] = s;
      });

      const verifiedItems = [];
      let totPerf = 0, totNonPerf = 0, totQty = 0, totVal = 0;
      const incoming = Array.isArray(payload.items) ? payload.items : [];
      for (let i = 0; i < incoming.length; i++) {
        const it = incoming[i];
        const qty = Math.max(0, parseInt(it.qty, 10) || 0);
        if (qty <= 0) continue;
        const stItem = stockMap[it.stockKey];
        if (!stItem) return jsonOut_({ status: 'error', message: `Stock item ${it.stockKey} not found in FG Store.` });
        if (qty > stItem.currentStock) {
          return jsonOut_({ status: 'error', message: `Insufficient FG Store stock for ${stItem.productName} (${stItem.grade}). Available: ${stItem.currentStock}.` });
        }
        const lineVal = Math.round(qty * stItem.unitPrice);
        if (stItem.grade === 'Perfect') totPerf += qty;
        else totNonPerf += qty;
        totQty += qty;
        totVal += lineVal;
        verifiedItems.push({
          stockKey: stItem.stockKey,
          productId: stItem.productId,
          productName: stItem.productName,
          grade: stItem.grade,
          unit: stItem.unit,
          qty: qty,
          unitPrice: stItem.unitPrice,
          lineValue: lineVal,
        });
      }

      if (verifiedItems.length === 0) {
        return jsonOut_({ status: 'error', message: 'Select at least one finished product from FG Store Stock to issue to Sales Unit.' });
      }

      const bDate = String(payload.businessDate || '').trim() || new Date().toISOString().slice(0, 10);
      const issueId = 'FGI-' + bDate.replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);
      const summary = verifiedItems.map(x => `${x.productName} [${x.grade}] x${x.qty}`).join('; ');

      getFgIssuesSheet_().appendRow([
        issueId,
        new Date().toISOString(),
        bDate,
        String(payload.destinationSalesUnit || 'Main Sales Unit').trim(),
        String(payload.receivingSalesOfficer || '').trim(),
        summary,
        totPerf,
        totNonPerf,
        totQty,
        totVal,
        staffSession.fullName,
        staffSession.role,
        'Pending Approval',
        '',
        '',
        String(payload.notes || '').trim(),
        JSON.stringify(verifiedItems),
      ]);

      logAudit_(staffSession.fullName, staffSession.role, 'FG_ISSUE_REQUESTED', `${issueId} -> ${payload.destinationSalesUnit || 'Sales Unit'}: ${totQty} loaves (${totPerf} Perf, ${totNonPerf} Non-Perf, NGN ${totVal})`);
      return jsonOut_({ status: 'success', issueId, totalQty: totQty, totalValue: totVal });
    }

    // --- 9E. FINISHED GOODS STORE: APPROVE ISSUE TO SALES UNIT (DEDUCTS FG STOCK & AUTO-QUEUES SALES_RECEIVES) ---
    if (action === 'approve_fg_issue') {
      if (['Admin', 'Dispatch', 'SalesUnit'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Dispatch Supervisor, Sales Unit Officer, or Admin can approve FG Store issues to Sales Unit.' });
      }
      const decision = String(payload.decision || ''); // 'Issued to Sales Unit' | 'Rejected'
      if (decision !== 'Issued to Sales Unit' && decision !== 'Rejected') {
        return jsonOut_({ status: 'error', message: 'Invalid approval decision.' });
      }
      const sheet = getFgIssuesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'FG Issue not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.issueId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'FG Issue ID not found.' });

      const iss = rowToFgIssue_(sheet.getRange(targetRow, 1, 1, FG_ISSUE_HEADERS.length).getValues()[0]);
      if (iss.approvalStatus !== 'Pending Approval') {
        return jsonOut_({ status: 'error', message: `FG Issue ${iss.issueId} is already ${iss.approvalStatus}.` });
      }
      if (staffSession.role !== 'Admin' && iss.issuedBy === staffSession.fullName) {
        return jsonOut_({ status: 'error', message: 'Separation of duties: You cannot approve an FG Store issue you created yourself.' });
      }

      const approverLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      const note = String(payload.note || '').trim();
      const mergedNotes = note ? (iss.notes ? `${iss.notes} | ${note}` : note) : iss.notes;

      if (decision === 'Rejected') {
        sheet.getRange(targetRow, 13, 1, 4).setValues([['Rejected', approverLabel, nowIso, mergedNotes]]);
        logAudit_(staffSession.fullName, staffSession.role, 'FG_ISSUE_REJECTED', `${iss.issueId}${note ? ': ' + note : ''}`);
        return jsonOut_({ status: 'success' });
      }

      // Atomically verify & deduct from FG_Stock
      const stSheet = getFgStockSheet_();
      const stLr = stSheet.getLastRow();
      const stRows = stLr > 1 ? stSheet.getRange(2, 1, stLr - 1, FG_STOCK_HEADERS.length).getValues() : [];
      const rowLookup = {};
      stRows.forEach((r, idx) => {
        const s = rowToFgStock_(r);
        rowLookup[s.stockKey] = { rowNum: idx + 2, stock: s };
      });

      for (let i = 0; i < iss.items.length; i++) {
        const it = iss.items[i];
        const entry = rowLookup[it.stockKey];
        if (!entry) return jsonOut_({ status: 'error', message: `Item ${it.productName} (${it.grade}) not found in FG_Stock.` });
        if (Number(it.qty) > entry.stock.currentStock) {
          return jsonOut_({ status: 'error', message: `Insufficient FG Stock for ${it.productName} (${it.grade}). Available: ${entry.stock.currentStock}, Needed: ${it.qty}.` });
        }
      }

      iss.items.forEach(it => {
        const entry = rowLookup[it.stockKey];
        const cur = entry.stock;
        const nextIssued = cur.totalIssued + Number(it.qty);
        const nextStock = cur.currentStock - Number(it.qty);
        const nextVal = Math.round(nextStock * cur.unitPrice);
        stSheet.getRange(entry.rowNum, 7, 1, 6).setValues([[cur.totalReceived, nextIssued, nextStock, nextVal, cur.lastReceivedAt, nowIso]]);
        cur.totalIssued = nextIssued;
        cur.currentStock = nextStock;
      });

      sheet.getRange(targetRow, 13, 1, 4).setValues([['Issued to Sales Unit', approverLabel, nowIso, mergedNotes]]);
      const queuedSales = createSalesIncomingFromFg_(iss, approverLabel);
      logAudit_(staffSession.fullName, staffSession.role, 'FG_ISSUE_APPROVED', `${iss.issueId}: Issued ${iss.totalQty} loaves to ${iss.destinationSalesUnit} (Queued ${queuedSales} item(s) to Sales Unit)`);
      return jsonOut_({ status: 'success', queuedSales });
    }

    // --- 9F. SALES UNIT: CONFIRM OR FLAG RECEIPT FROM FINISHED GOODS STORE ---
    if (action === 'confirm_sales_receipt') {
      if (['Admin', 'SalesUnit', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Sales Unit Officer, Dispatch, or Admin can confirm Sales Unit stock receipts.' });
      }
      const decision = String(payload.decision || 'Received'); // 'Received' | 'Discrepancy Flagged'
      if (decision !== 'Received' && decision !== 'Discrepancy Flagged') {
        return jsonOut_({ status: 'error', message: 'Invalid decision.' });
      }
      const sheet = getSalesReceivesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Sales receipt not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.receiveId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Sales Receive ID not found.' });

      const rec = rowToSalesReceive_(sheet.getRange(targetRow, 1, 1, SALES_RECEIVE_HEADERS.length).getValues()[0]);
      if (rec.receiptStatus === 'Received') {
        return jsonOut_({ status: 'error', message: `Receipt ${rec.receiveId} has already been confirmed into Sales Unit stock.` });
      }

      const receiverLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      const note = String(payload.note || '').trim();
      const mergedNotes = note ? (rec.notes ? `${rec.notes} | ${note}` : note) : rec.notes;

      if (decision === 'Discrepancy Flagged') {
        sheet.getRange(targetRow, 15, 1, 4).setValues([['Discrepancy Flagged', receiverLabel, nowIso, mergedNotes]]);
        logAudit_(staffSession.fullName, staffSession.role, 'SALES_RECEIPT_FLAGGED', `${rec.receiveId} (${rec.productName} - ${rec.grade}): ${note}`);
        return jsonOut_({ status: 'success' });
      }

      const qtyConfirmed = payload.qtyConfirmed !== undefined && payload.qtyConfirmed !== ''
        ? Math.max(0, parseInt(payload.qtyConfirmed, 10) || 0)
        : rec.qtyIssued;
      if (!(qtyConfirmed > 0)) {
        return jsonOut_({ status: 'error', message: 'Confirmed quantity must be greater than zero.' });
      }
      const variance = rec.qtyIssued - qtyConfirmed;
      const confirmedVal = Math.round(qtyConfirmed * rec.unitPrice);

      const nextStock = creditSalesStock_(rec.productId, rec.productName, rec.grade, rec.unit, qtyConfirmed, rec.unitPrice);

      sheet.getRange(targetRow, 10, 1, 9).setValues([[
        qtyConfirmed, variance, rec.unitPrice, confirmedVal,
        rec.fgApprovedBy, 'Received', receiverLabel, nowIso, mergedNotes
      ]]);

      logAudit_(staffSession.fullName, staffSession.role, 'SALES_RECEIPT_CONFIRMED', `${rec.receiveId} (${rec.fgIssueId}): Accepted +${qtyConfirmed} ${rec.unit} [${rec.grade}] ${rec.productName} (Sales Stock: ${nextStock})`);
      return jsonOut_({ status: 'success', qtyConfirmed, variance, currentSalesStock: nextStock });
    }

    // --- 9G. SALES UNIT: CREATE CUSTOMER OR MARKETER RELEASE REQUEST (LOCKS UNTIL CASHIER CONFIRMS PAYMENT) ---
    if (action === 'create_sales_release') {
      if (['Admin', 'SalesUnit', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Sales Unit Officer, Dispatch, or Admin can create product release requests.' });
      }
      const recipientType = String(payload.recipientType || 'Customer').trim();
      if (recipientType !== 'Customer' && recipientType !== 'Marketer') {
        return jsonOut_({ status: 'error', message: 'Recipient Type must be Customer or Marketer.' });
      }
      const recipientName = String(payload.recipientName || '').trim();
      if (!recipientName) return jsonOut_({ status: 'error', message: 'Customer or Marketer name is required.' });

      const stSheet = getSalesStockSheet_();
      const stLr = stSheet.getLastRow();
      const stRows = stLr > 1 ? stSheet.getRange(2, 1, stLr - 1, SALES_STOCK_HEADERS.length).getValues() : [];
      const stockMap = {};
      stRows.forEach(r => {
        const s = rowToSalesStock_(r);
        stockMap[s.stockKey] = s;
      });

      const verifiedItems = [];
      let totalUnits = 0;
      let totalAmount = 0;
      const incoming = Array.isArray(payload.items) ? payload.items : [];
      for (let i = 0; i < incoming.length; i++) {
        const it = incoming[i];
        const qty = Math.max(0, parseInt(it.qty, 10) || 0);
        if (qty <= 0) continue;
        const stItem = stockMap[it.stockKey];
        if (!stItem) return jsonOut_({ status: 'error', message: `Item ${it.stockKey} not found in Sales Unit stock.` });
        if (qty > stItem.currentStock) {
          return jsonOut_({ status: 'error', message: `Insufficient Sales Unit stock for ${stItem.productName} (${stItem.grade}). Available: ${stItem.currentStock}.` });
        }
        const unitPrice = it.unitPrice !== undefined && it.unitPrice !== '' ? Math.max(0, Number(it.unitPrice)) : stItem.unitPrice;
        const lineAmt = Math.round(qty * unitPrice);
        totalUnits += qty;
        totalAmount += lineAmt;
        verifiedItems.push({
          stockKey: stItem.stockKey,
          productId: stItem.productId,
          productName: stItem.productName,
          grade: stItem.grade,
          unit: stItem.unit,
          qty: qty,
          unitPrice: unitPrice,
          lineAmount: lineAmt,
        });
      }

      if (verifiedItems.length === 0) {
        return jsonOut_({ status: 'error', message: 'Select at least one item from Sales Unit stock.' });
      }

      const bDate = String(payload.businessDate || '').trim() || new Date().toISOString().slice(0, 10);
      const releaseId = 'REL-' + bDate.replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);
      const summary = verifiedItems.map(x => `${x.productName} [${x.grade}] x${x.qty}`).join('; ');

      getSalesReleasesSheet_().appendRow([
        releaseId,
        new Date().toISOString(),
        bDate,
        recipientType,
        recipientName,
        String(payload.recipientRef || '').trim(),
        String(payload.phone || '').trim(),
        String(payload.salesPoint || 'Main Sales Counter').trim(),
        summary,
        totalUnits,
        totalAmount,
        'Awaiting Cashier Confirmation',
        `${staffSession.fullName} (${staffSession.role})`,
        '',
        '',
        0,
        '',
        '',
        '',
        '',
        '',
        String(payload.releaseNotes || '').trim(),
        JSON.stringify(verifiedItems),
      ]);

      logAudit_(staffSession.fullName, staffSession.role, 'SALES_RELEASE_REQUESTED', `${releaseId} [${recipientType}: ${recipientName}]: ${totalUnits} loaves (NGN ${totalAmount}) — Awaiting Cashier Payment Confirmation`);
      return jsonOut_({ status: 'success', releaseId, totalUnits, totalAmount });
    }

    // --- 9H. CASHIER UNIT (ACCOUNTS / ADMIN): CONFIRM OR REJECT PAYMENT FOR SALES RELEASE ---
    if (action === 'cashier_confirm_sales_payment') {
      if (['Admin', 'Accounts', 'Cashier'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Strict Control: Only Cashier / Accounts Unit or Super Admin can confirm payment for product releases.' });
      }
      const decision = String(payload.decision || ''); // 'Confirmed' | 'Cancelled / Rejected'
      if (decision !== 'Confirmed' && decision !== 'Cancelled / Rejected') {
        return jsonOut_({ status: 'error', message: 'Invalid Cashier decision.' });
      }
      const sheet = getSalesReleasesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Sales release request not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.releaseId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Release ID not found.' });

      const rel = rowToSalesRelease_(sheet.getRange(targetRow, 1, 1, SALES_RELEASE_HEADERS.length).getValues()[0]);
      if (rel.releaseStatus !== 'Awaiting Cashier Confirmation') {
        return jsonOut_({ status: 'error', message: `Release ${rel.releaseId} is already "${rel.releaseStatus}".` });
      }

      const cashierLabel = `${staffSession.fullName} (${staffSession.role === 'Accounts' ? 'Cashier / Accounts' : staffSession.role})`;
      const nowIso = new Date().toISOString();

      if (decision === 'Cancelled / Rejected') {
        sheet.getRange(targetRow, 12).setValue('Cancelled / Rejected');
        sheet.getRange(targetRow, 17, 1, 3).setValues([[cashierLabel, nowIso, String(payload.cashierNotes || 'Payment not confirmed').trim()]]);
        logAudit_(staffSession.fullName, staffSession.role, 'CASHIER_PAYMENT_REJECTED', `${rel.releaseId} (${rel.recipientName}): ${payload.cashierNotes || 'Rejected'}`);
        return jsonOut_({ status: 'success' });
      }

      const payMethod = String(payload.paymentMethod || 'Bank Transfer').trim();
      const payRef = String(payload.paymentRef || '').trim();
      const amtConfirmed = Number(payload.amountConfirmed !== undefined && payload.amountConfirmed !== '' ? payload.amountConfirmed : rel.totalAmount);
      if (payMethod !== 'Approved Marketer Credit' && !(amtConfirmed > 0)) {
        return jsonOut_({ status: 'error', message: 'Confirmed payment amount must be greater than zero.' });
      }

      sheet.getRange(targetRow, 12).setValue('Payment Confirmed — Ready to Release');
      sheet.getRange(targetRow, 14, 1, 6).setValues([[
        payMethod,
        payRef,
        amtConfirmed,
        cashierLabel,
        nowIso,
        String(payload.cashierNotes || '').trim()
      ]]);

      if (rel.totalAmount > 0) {
        const cashAcct = paymentMethodToCashAccount_(payMethod);
        const paidNow = payMethod === 'Approved Marketer Credit' ? 0 : Math.min(rel.totalAmount, amtConfirmed || rel.totalAmount);
        const arDue = Math.max(0, rel.totalAmount - paidNow);
        let pAmt = 0, npAmt = 0;
        (rel.items || []).forEach(it => {
          if (it.grade === 'Non-Perfect Sellable') npAmt += Number(it.lineAmount || 0);
          else pAmt += Number(it.lineAmount || 0);
        });
        if (pAmt + npAmt <= 0) pAmt = rel.totalAmount;
        const sLines = [];
        if (paidNow > 0) sLines.push({ accountCode: cashAcct, debit: paidNow, credit: 0, memo: `${payMethod} ${payRef}`.trim() });
        if (arDue > 0) sLines.push({ accountCode: '1110', debit: arDue, credit: 0, memo: `${rel.recipientType}: ${rel.recipientName}` });
        const revAcct = rel.recipientType === 'Marketer' ? '4030' : '4020';
        if (pAmt > 0) sLines.push({ accountCode: revAcct, debit: 0, credit: pAmt, memo: rel.recipientName });
        if (npAmt > 0) sLines.push({ accountCode: '4040', debit: 0, credit: npAmt, memo: 'Grade B Sellable' });
        safeAutoPostGl_({
          entryDate: rel.businessDate,
          sourceModule: 'Sales_Unit',
          sourceRefId: rel.releaseId,
          description: `Sales Unit Release (${rel.recipientType}: ${rel.recipientName})`,
          postedBy: staffSession.fullName,
          postedRole: staffSession.role,
          lines: sLines,
        });
      }
      logAudit_(staffSession.fullName, staffSession.role, 'CASHIER_PAYMENT_CONFIRMED', `${rel.releaseId} (${rel.recipientType}: ${rel.recipientName}): Confirmed NGN ${amtConfirmed} via ${payMethod}${payRef ? ' [Ref: ' + payRef + ']' : ''}`);
      return jsonOut_({ status: 'success' });
    }

    // --- 9I. SALES UNIT: PHYSICALLY RELEASE PRODUCTS TO CUSTOMER / MARKETER (ONLY AFTER CASHIER CONFIRMATION) ---
    if (action === 'release_sales_products') {
      if (['Admin', 'SalesUnit', 'Dispatch'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Sales Unit Officer, Dispatch, or Admin can release products.' });
      }
      const sheet = getSalesReleasesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Sales release not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.releaseId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Release ID not found.' });

      const rel = rowToSalesRelease_(sheet.getRange(targetRow, 1, 1, SALES_RELEASE_HEADERS.length).getValues()[0]);
      // STRICT CASHIER PAYMENT GATE
      if (rel.releaseStatus !== 'Payment Confirmed — Ready to Release' || !rel.cashierConfirmedBy) {
        return jsonOut_({ status: 'error', message: `BLOCKED: Release ${rel.releaseId} cannot be handed out until Cashier Unit confirms payment (Current status: ${rel.releaseStatus}).` });
      }

      // Atomically verify & deduct all items from Sales_Stock
      const stSheet = getSalesStockSheet_();
      const stLr = stSheet.getLastRow();
      const stRows = stLr > 1 ? stSheet.getRange(2, 1, stLr - 1, SALES_STOCK_HEADERS.length).getValues() : [];
      const rowLookup = {};
      stRows.forEach((r, idx) => {
        const s = rowToSalesStock_(r);
        rowLookup[s.stockKey] = { rowNum: idx + 2, stock: s };
      });

      for (let i = 0; i < rel.items.length; i++) {
        const it = rel.items[i];
        const entry = rowLookup[it.stockKey];
        if (!entry) return jsonOut_({ status: 'error', message: `Item ${it.productName} (${it.grade}) not found in Sales Unit stock.` });
        if (Number(it.qty) > entry.stock.currentStock) {
          return jsonOut_({ status: 'error', message: `Insufficient Sales Unit stock for ${it.productName} (${it.grade}). Available: ${entry.stock.currentStock}, Needed: ${it.qty}.` });
        }
      }

      const nowIso = new Date().toISOString();
      rel.items.forEach(it => {
        const entry = rowLookup[it.stockKey];
        const cur = entry.stock;
        const nextReleased = cur.totalReleased + Number(it.qty);
        const nextStock = cur.currentStock - Number(it.qty);
        const nextVal = Math.round(nextStock * cur.unitPrice);
        stSheet.getRange(entry.rowNum, 7, 1, 5).setValues([[cur.totalReceived, nextReleased, nextStock, nextVal, nowIso]]);
        cur.totalReleased = nextReleased;
        cur.currentStock = nextStock;
      });

      const releaserLabel = `${staffSession.fullName} (${staffSession.role})`;
      const relNote = String(payload.releaseNotes || '').trim();
      const mergedNote = relNote ? (rel.releaseNotes ? `${rel.releaseNotes} | ${relNote}` : relNote) : rel.releaseNotes;

      sheet.getRange(targetRow, 12).setValue('Released');
      sheet.getRange(targetRow, 20, 1, 3).setValues([[releaserLabel, nowIso, mergedNote]]);

      logAudit_(staffSession.fullName, staffSession.role, 'SALES_PRODUCTS_RELEASED', `${rel.releaseId}: Released ${rel.totalUnits} loaves (NGN ${rel.totalAmount}) to ${rel.recipientType} "${rel.recipientName}" (Cashier: ${rel.cashierConfirmedBy})`);
      return jsonOut_({ status: 'success' });
    }

    // --- 10A. EXPENSES: SUBMIT NEW EXPENSE CLAIM / VOUCHER ---
    if (action === 'create_expense') {
      const amount = Number(payload.amount || 0);
      if (!(amount > 0)) return jsonOut_({ status: 'error', message: 'Expense amount must be greater than zero.' });
      const vendor = String(payload.vendor || '').trim();
      const description = String(payload.description || '').trim();
      if (!vendor || !description) return jsonOut_({ status: 'error', message: 'Vendor/Payee and expense description are required.' });

      const coaMap = readCoaMap_();
      const acctCode = String(payload.accountCode || '6090').trim();
      const acct = coaMap[acctCode];
      if (!acct) return jsonOut_({ status: 'error', message: `Expense account ${acctCode} not found in Chart of Accounts.` });

      const expDate = String(payload.expenseDate || new Date().toISOString().slice(0, 10)).trim();
      const expId = 'EXP-' + expDate.replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);
      const voucherUrl = payload.voucherBase64
        ? saveExpenseVoucherToDrive_(payload.voucherBase64, payload.voucherMimeType, payload.voucherName, expId)
        : '';
      const payMethod = String(payload.paymentMethod || 'Bank Transfer').trim();
      const payAcctCode = String(payload.paymentAccountCode || paymentMethodToCashAccount_(payMethod)).trim();

      getExpensesSheet_().appendRow([
        expId,
        new Date().toISOString(),
        expDate,
        acct.code,
        acct.name,
        String(payload.department || 'Operations').trim(),
        vendor,
        description,
        Math.round(amount * 100) / 100,
        payMethod,
        payAcctCode,
        String(payload.paymentRef || '').trim(),
        voucherUrl,
        'Pending Approval',
        staffSession.fullName,
        staffSession.role,
        '',
        '',
        '',
        '',
        '',
        String(payload.notes || '').trim(),
      ]);

      logAudit_(staffSession.fullName, staffSession.role, 'EXPENSE_SUBMITTED', `${expId}: ${acct.code} ${acct.name} — ${vendor} (NGN ${amount})`);
      return jsonOut_({ status: 'success', expenseId: expId, voucherUrl });
    }

    // --- 10B. EXPENSES: L1 SUPERVISOR / ADMIN APPROVAL OR REJECTION ---
    if (action === 'approve_expense') {
      if (['Admin', 'Dispatch', 'Accounts'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Supervisor/Dispatch, Accounts, or Admin can approve or reject expense claims.' });
      }
      const decision = String(payload.decision || ''); // 'Approved — Ready to Pay' | 'Rejected'
      if (decision !== 'Approved — Ready to Pay' && decision !== 'Rejected') {
        return jsonOut_({ status: 'error', message: 'Invalid approval decision.' });
      }
      const sheet = getExpensesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Expense not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.expenseId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Expense ID not found.' });

      const ex = rowToExpense_(sheet.getRange(targetRow, 1, 1, EXPENSE_HEADERS.length).getValues()[0]);
      if (ex.status !== 'Pending Approval') {
        return jsonOut_({ status: 'error', message: `Expense ${ex.expenseId} is already "${ex.status}".` });
      }
      if (staffSession.role !== 'Admin' && ex.submittedBy === staffSession.fullName) {
        return jsonOut_({ status: 'error', message: 'Separation of duties: You cannot approve your own expense claim.' });
      }

      const approverLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      const note = String(payload.note || '').trim();
      const mergedNote = note ? (ex.notes ? `${ex.notes} | ${decision}: ${note}` : `${decision}: ${note}`) : ex.notes;

      sheet.getRange(targetRow, 14).setValue(decision);
      sheet.getRange(targetRow, 17, 1, 2).setValues([[approverLabel, nowIso]]);
      sheet.getRange(targetRow, 22).setValue(mergedNote);

      logAudit_(staffSession.fullName, staffSession.role, decision === 'Rejected' ? 'EXPENSE_REJECTED' : 'EXPENSE_L1_APPROVED', `${ex.expenseId} (${ex.vendor} — NGN ${ex.amount})`);
      return jsonOut_({ status: 'success' });
    }

    // --- 10C. EXPENSES: L2 CASHIER / ACCOUNTS PAY & POST TO GENERAL LEDGER ---
    if (action === 'pay_expense') {
      if (['Admin', 'Accounts'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Accounts / Cashier or Admin can disburse and post expenses to the General Ledger.' });
      }
      const sheet = getExpensesSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Expense not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.expenseId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Expense ID not found.' });

      const ex = rowToExpense_(sheet.getRange(targetRow, 1, 1, EXPENSE_HEADERS.length).getValues()[0]);
      if (ex.status === 'Paid & Posted') {
        return jsonOut_({ status: 'error', message: `Expense ${ex.expenseId} is already Paid & Posted.` });
      }
      if (ex.status !== 'Approved — Ready to Pay' && !(staffSession.role === 'Admin' && ex.status === 'Pending Approval')) {
        return jsonOut_({ status: 'error', message: `Expense ${ex.expenseId} must be L1 Approved before Cashier disbursement.` });
      }

      const coaMap = readCoaMap_();
      const payMethod = String(payload.paymentMethod || ex.paymentMethod || 'Bank Transfer').trim();
      const payAcctCode = String(payload.paymentAccountCode || ex.paymentAccountCode || paymentMethodToCashAccount_(payMethod)).trim();
      if (!coaMap[payAcctCode]) {
        return jsonOut_({ status: 'error', message: `Payment source account ${payAcctCode} not found in Chart of Accounts.` });
      }
      const payRef = String(payload.paymentRef || ex.paymentRef || '').trim();
      const payerLabel = `${staffSession.fullName} (${staffSession.role})`;
      const nowIso = new Date().toISOString();
      const note = String(payload.note || '').trim();
      const mergedNote = note ? (ex.notes ? `${ex.notes} | Paid: ${note}` : `Paid: ${note}`) : ex.notes;

      // Post balanced double-entry journal to GL_Journal!
      const expAcctCode = coaMap[ex.accountCode] ? ex.accountCode : '6090';
      const glRes = postGlJournalEntry_({
        entryDate: ex.expenseDate || nowIso.slice(0, 10),
        sourceModule: 'Expenses',
        sourceRefId: ex.expenseId,
        description: `Expense: ${ex.vendor} — ${ex.description}`,
        postedBy: staffSession.fullName,
        postedRole: staffSession.role,
        notes: payRef ? `Ref: ${payRef}` : '',
        coaMap,
        lines: [
          { accountCode: expAcctCode, debit: ex.amount, credit: 0, memo: ex.department },
          { accountCode: payAcctCode, debit: 0, credit: ex.amount, memo: `${payMethod} ${payRef}`.trim() },
        ],
      });

      const l1By = ex.l1ApprovedBy || payerLabel;
      const l1At = ex.l1ApprovedAt || nowIso;
      sheet.getRange(targetRow, 10, 1, 3).setValues([[payMethod, payAcctCode, payRef]]);
      sheet.getRange(targetRow, 14).setValue('Paid & Posted');
      sheet.getRange(targetRow, 17, 1, 6).setValues([[l1By, l1At, payerLabel, nowIso, glRes.entryId || '', mergedNote]]);

      logAudit_(staffSession.fullName, staffSession.role, 'EXPENSE_PAID_POSTED', `${ex.expenseId}: Paid NGN ${ex.amount} to ${ex.vendor} via ${payMethod} (GL: ${glRes.entryId || 'synced'})`);
      return jsonOut_({ status: 'success', glEntryId: glRes.entryId || '' });
    }

    // --- 10D. ACCOUNTING: ADD / UPDATE CHART OF ACCOUNTS ENTRY ---
    if (action === 'save_coa_account') {
      if (['Admin', 'Accounts'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Accounts or Admin can manage the Chart of Accounts.' });
      }
      const acct = payload.account || {};
      const code = String(acct.code || '').trim();
      const name = String(acct.name || '').trim();
      const type = String(acct.type || 'Expense').trim();
      if (!code || !name) return jsonOut_({ status: 'error', message: 'Account Code and Account Name are required.' });
      if (['Asset', 'Liability', 'Equity', 'Income', 'COGS', 'Expense'].indexOf(type) === -1) {
        return jsonOut_({ status: 'error', message: 'Invalid Account Type.' });
      }
      const defaultNormal = (type === 'Asset' || type === 'COGS' || type === 'Expense') ? 'Debit' : 'Credit';
      const normalBal = String(acct.normalBalance || defaultNormal).trim();
      const subCat = String(acct.subCategory || (type === 'Asset' ? 'Current Asset' : type === 'Liability' ? 'Current Liability' : type)).trim();
      const openBal = Number(acct.openingBalance || 0);
      const activeStr = acct.active === false ? 'FALSE' : 'TRUE';
      const notes = String(acct.notes || '').trim();

      const sheet = getCoaSheet_();
      const lr = sheet.getLastRow();
      let targetRow = -1;
      if (lr > 1) {
        const codes = sheet.getRange(2, 1, lr - 1, 1).getValues();
        for (let i = 0; i < codes.length; i++) {
          if (String(codes[i][0]).trim() === code) { targetRow = i + 2; break; }
        }
      }
      if (targetRow > -1) {
        sheet.getRange(targetRow, 2, 1, 7).setValues([[name, type, subCat, normalBal, openBal, activeStr, notes]]);
        logAudit_(staffSession.fullName, staffSession.role, 'COA_UPDATED', `${code} ${name} (${type}, Open: NGN ${openBal})`);
      } else {
        sheet.appendRow([code, name, type, subCat, normalBal, openBal, activeStr, notes]);
        logAudit_(staffSession.fullName, staffSession.role, 'COA_ADDED', `${code} ${name} (${type}, ${normalBal})`);
      }
      return jsonOut_({ status: 'success', code });
    }

    // --- 10E. ACCOUNTING: POST MANUAL DOUBLE-ENTRY JOURNAL ENTRY ---
    if (action === 'create_gl_journal') {
      if (['Admin', 'Accounts'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Accounts or Admin can post General Ledger journal entries.' });
      }
      const res = postGlJournalEntry_({
        entryDate: String(payload.entryDate || new Date().toISOString().slice(0, 10)).trim(),
        sourceModule: 'Manual',
        sourceRefId: String(payload.sourceRefId || '').trim(),
        description: String(payload.description || '').trim(),
        notes: String(payload.notes || '').trim(),
        postedBy: staffSession.fullName,
        postedRole: staffSession.role,
        lines: payload.lines || [],
      });
      logAudit_(staffSession.fullName, staffSession.role, 'GL_JOURNAL_POSTED', `${res.entryId}: ${payload.description || 'Manual Journal'} (Dr/Cr NGN ${res.totalDebit})`);
      return jsonOut_({ status: 'success', entryId: res.entryId, totalDebit: res.totalDebit });
    }

    // --- 10F. ACCOUNTING: REVERSE A POSTED JOURNAL ENTRY (AUDIT-SAFE) ---
    if (action === 'reverse_gl_journal') {
      if (['Admin', 'Accounts'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Accounts or Admin can reverse General Ledger entries.' });
      }
      const sheet = getGlJournalSheet_();
      const lr = sheet.getLastRow();
      if (lr <= 1) return jsonOut_({ status: 'error', message: 'Journal entry not found.' });
      const ids = sheet.getRange(2, 1, lr - 1, 1).getValues();
      let targetRow = -1;
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === String(payload.entryId)) { targetRow = i + 2; break; }
      }
      if (targetRow === -1) return jsonOut_({ status: 'error', message: 'Journal Entry ID not found.' });

      const orig = rowToGlJournal_(sheet.getRange(targetRow, 1, 1, GL_JOURNAL_HEADERS.length).getValues()[0]);
      if (orig.status === 'Reversed') {
        return jsonOut_({ status: 'error', message: `Journal entry ${orig.entryId} has already been reversed.` });
      }
      const reason = String(payload.reason || 'Reversing entry').trim();
      const revLines = (orig.lines || []).map(ln => ({
        accountCode: ln.accountCode,
        debit: ln.credit,
        credit: ln.debit,
        memo: `Reversal of ${orig.entryId}`,
      }));

      const revRes = postGlJournalEntry_({
        entryDate: new Date().toISOString().slice(0, 10),
        sourceModule: 'Reversal',
        sourceRefId: orig.entryId,
        description: `REVERSAL of ${orig.entryId}: ${orig.description}`,
        notes: reason,
        postedBy: staffSession.fullName,
        postedRole: staffSession.role,
        lines: revLines,
      });

      const mergedNote = orig.notes ? `${orig.notes} | Reversed by ${revRes.entryId}: ${reason}` : `Reversed by ${revRes.entryId}: ${reason}`;
      sheet.getRange(targetRow, 9).setValue('Reversed');
      sheet.getRange(targetRow, 12).setValue(mergedNote);

      logAudit_(staffSession.fullName, staffSession.role, 'GL_JOURNAL_REVERSED', `Reversed ${orig.entryId} via ${revRes.entryId} (${reason})`);
      return jsonOut_({ status: 'success', reversalEntryId: revRes.entryId });
    }

    // --- 10G. ACCOUNTING: ONE-CLICK SYNC ALL OPERATIONAL MODULES TO GENERAL LEDGER ---
    if (action === 'sync_operational_gl') {
      if (['Admin', 'Accounts'].indexOf(staffSession.role) === -1) {
        return jsonOut_({ status: 'error', message: 'Only Accounts or Admin can sync operational modules to the General Ledger.' });
      }
      const res = syncOperationalModulesToGl_(staffSession.fullName, staffSession.role);
      logAudit_(staffSession.fullName, staffSession.role, 'GL_OPERATIONAL_SYNC', `Synced ${res.posted} new journal entry/entries from operational modules (${res.skipped} already posted)`);
      return jsonOut_({ status: 'success', posted: res.posted, skipped: res.skipped });
    }

    // --- ADMIN-ONLY ACTIONS ---
    if (staffSession.role !== 'Admin') {
      return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Administrator privileges required.' });
    }

    // --- 9. SAVE / UPDATE STAFF (Edit Profile, Duplicate Username Guard, Hash PIN & Session Refresh) ---
    if (action === 'save_staff') {
      const sheet = getStaffSheet_();
      const lr = sheet.getLastRow();
      const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, STAFF_HEADERS.length).getValues() : [];
      const st = payload.staff || {};
      let targetRow = -1;
      let existing = null;
      for (let i = 0; i < rows.length; i++) {
        if (st.staffId && String(rows[i][0]) === String(st.staffId)) {
          targetRow = i + 2;
          existing = rowToStaffInternal_(rows[i]);
          break;
        }
      }

      const cleanFullName = String(st.fullName !== undefined ? st.fullName : (existing ? existing.fullName : '')).trim();
      const cleanUsername = String(st.username !== undefined ? st.username : (existing ? existing.username : '')).trim().toLowerCase();
      if (!cleanFullName) {
        return jsonOut_({ status: 'error', message: 'Staff full name cannot be empty.' });
      }
      if (!cleanUsername || cleanUsername.length < 2) {
        return jsonOut_({ status: 'error', message: 'Username must be at least 2 characters.' });
      }
      if (/\s/.test(cleanUsername)) {
        return jsonOut_({ status: 'error', message: 'Username cannot contain spaces. Use letters, numbers, dots, or underscores.' });
      }

      // Enforce unique username across all Staff_Users rows (case-insensitive)
      for (let i = 0; i < rows.length; i++) {
        const otherId = String(rows[i][0] || '');
        const otherUser = String(rows[i][2] || '').trim().toLowerCase();
        if (otherUser === cleanUsername && (!existing || otherId !== existing.staffId)) {
          return jsonOut_({ status: 'error', message: `Username "${cleanUsername}" is already assigned to ${rows[i][1]} (${otherId}). Choose a different username.` });
        }
      }

      const nextRole = String(st.role || (existing ? existing.role : '')).trim();
      if (VALID_STAFF_ROLES.indexOf(nextRole) === -1) {
        return jsonOut_({ status: 'error', message: 'Invalid staff role: ' + nextRole });
      }

      const rawPin = String(st.pin || '').trim();
      if (targetRow > -1) {
        const nextStatus = String(st.status || existing.status).trim();
        const roleChanged = existing.role !== nextRole;
        const nameChanged = existing.fullName !== cleanFullName;
        const usernameChanged = existing.username.toLowerCase() !== cleanUsername;

        if (st.staffId === staffSession.staffId && nextRole !== 'Admin') {
          return jsonOut_({ status: 'error', message: 'You cannot change your own active Admin role. Have another Admin update your role.' });
        }
        if (st.staffId === staffSession.staffId && nextStatus !== 'Active') {
          return jsonOut_({ status: 'error', message: 'You cannot disable your own active Admin account.' });
        }
        if (existing.role === 'Admin' && existing.status === 'Active' && (nextRole !== 'Admin' || nextStatus !== 'Active')) {
          let otherActiveAdmins = 0;
          for (let i = 0; i < rows.length; i++) {
            const other = rowToStaffInternal_(rows[i]);
            if (other.staffId !== existing.staffId && other.role === 'Admin' && other.status === 'Active') {
              otherActiveAdmins++;
            }
          }
          if (otherActiveAdmins === 0) {
            return jsonOut_({ status: 'error', message: 'Cannot demote or disable the last active Administrator account.' });
          }
        }

        const finalPinCell = rawPin ? hashSecret_(rawPin) : existing.pinHash;
        const emailVal = st.email !== undefined ? String(st.email || '').trim() : existing.email;
        const phoneVal = st.phone !== undefined ? String(st.phone || '').trim() : existing.phone;
        const mfaEn = st.mfaEnabled !== undefined ? (st.mfaEnabled ? 'TRUE' : 'FALSE') : (existing.mfaEnabled ? 'TRUE' : 'FALSE');
        const mfaMeth = st.mfaMethod ? String(st.mfaMethod).trim() : existing.mfaMethod;
        const totpVal = payload.resetMfa ? '' : existing.totpSecret;
        const mustChange = rawPin ? 'TRUE' : (st.mustChangePassword !== undefined ? (st.mustChangePassword ? 'TRUE' : 'FALSE') : (existing.mustChangePassword ? 'TRUE' : 'FALSE'));

        sheet.getRange(targetRow, 2, 1, 5).setValues([[cleanFullName, cleanUsername, nextRole, finalPinCell, nextStatus]]);
        sheet.getRange(targetRow, 9, 1, 6).setValues([[emailVal, phoneVal, mfaEn, mfaMeth, totpVal, mustChange]]);

        // Keep linked HR_Employees full name in sync if spelling was corrected
        if (nameChanged) {
          try {
            const hrSheet = getHrEmployeesSheet_();
            const hrLr = hrSheet.getLastRow();
            if (hrLr > 1) {
              const hrRows = hrSheet.getRange(2, 1, hrLr - 1, 4).getValues();
              for (let i = 0; i < hrRows.length; i++) {
                if (String(hrRows[i][1]) === existing.staffId && String(hrRows[i][3]).trim() === existing.fullName) {
                  hrSheet.getRange(i + 2, 4).setValue(cleanFullName);
                }
              }
            }
          } catch (syncErr) {}
        }

        // Refresh Admin's own cached session token if they edited their own name/username; revoke other users' sessions on sensitive/identity changes
        let updatedUser = null;
        if (st.staffId === staffSession.staffId) {
          const refreshedSession = {
            staffId: existing.staffId,
            fullName: cleanFullName,
            username: cleanUsername,
            role: nextRole,
            issuedAt: staffSession.issuedAt || Date.now(),
          };
          CacheService.getScriptCache().put('STAFF_TOK_' + payload.token, JSON.stringify(refreshedSession), SESSION_TTL_SECONDS);
          updatedUser = {
            staffId: existing.staffId,
            fullName: cleanFullName,
            username: cleanUsername,
            role: nextRole,
          };
        } else if (roleChanged || usernameChanged || nameChanged || nextStatus !== 'Active' || rawPin || payload.resetMfa) {
          revokeStaffSessions_(st.staffId);
        }

        const diffs = [];
        if (nameChanged) diffs.push(`Name "${existing.fullName}" -> "${cleanFullName}"`);
        if (usernameChanged) diffs.push(`Username "${existing.username}" -> "${cleanUsername}"`);
        if (roleChanged) diffs.push(`Role ${existing.role} -> ${nextRole}`);
        if (existing.email !== emailVal) diffs.push(`Email "${existing.email || 'none'}" -> "${emailVal || 'none'}"`);
        if (existing.phone !== phoneVal) diffs.push(`Phone "${existing.phone || 'none'}" -> "${phoneVal || 'none'}"`);
        if (existing.mfaMethod !== mfaMeth) diffs.push(`MFA ${existing.mfaMethod} -> ${mfaMeth}`);
        if (existing.status !== nextStatus) diffs.push(`Status ${existing.status} -> ${nextStatus}`);

        const profileEdited = nameChanged || usernameChanged || existing.email !== emailVal || existing.phone !== phoneVal || existing.mfaMethod !== mfaMeth;
        const auditAction = payload.resetMfa
          ? 'RESET_STAFF_MFA'
          : (rawPin ? 'RESET_STAFF_PIN' : (profileEdited ? 'EDIT_STAFF_PROFILE' : (roleChanged ? 'CHANGE_STAFF_ROLE' : 'UPDATE_STAFF')));
        const auditDetails = diffs.length > 0
          ? `${existing.staffId}: ${diffs.join('; ')}`
          : `${cleanFullName} (${cleanUsername} — ${nextRole} / ${nextStatus})`;
        logAudit_(staffSession.fullName, 'Admin', auditAction, auditDetails);
        return jsonOut_({
          status: 'success',
          staffId: existing.staffId,
          fullName: cleanFullName,
          username: cleanUsername,
          role: nextRole,
          previousRole: existing.role,
          plainPin: rawPin || '',
          updatedUser: updatedUser,
          sessionRevoked: st.staffId !== staffSession.staffId && (roleChanged || usernameChanged || nameChanged || nextStatus !== 'Active' || Boolean(rawPin) || Boolean(payload.resetMfa)),
        });
      } else {
        if (!rawPin) return jsonOut_({ status: 'error', message: 'A temporary PIN or password is required for new staff.' });
        const newId = 'STF-' + String(lr).padStart(3, '0');
        sheet.appendRow([
          newId, cleanFullName, cleanUsername, nextRole, hashSecret_(rawPin), st.status || 'Active',
          new Date().toISOString(), '',
          String(st.email || '').trim(), String(st.phone || '').trim(),
          'TRUE', String(st.mfaMethod || 'Auto').trim(), '', 'TRUE'
        ]);
        logAudit_(staffSession.fullName, 'Admin', 'ADD_STAFF', `Added ${cleanFullName} (${cleanUsername} / ${nextRole}) — MFA & 1st-login change enabled`);
        return jsonOut_({ status: 'success', staffId: newId, plainPin: rawPin });
      }
    }

    // --- 10. SAVE / UPDATE CUSTOMER (Edit Profile, Hash PIN & Enforces First-Login Change on Add/Reset) ---
    if (action === 'save_customer') {
      const sheet = getCustomersSheet_();
      const lr = sheet.getLastRow();
      const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, CUSTOMER_HEADERS.length).getValues() : [];
      const c = payload.customer || {};
      let targetRow = -1;
      let existing = null;
      for (let i = 0; i < rows.length; i++) {
        if (c.customerCode && String(rows[i][0]) === String(c.customerCode)) {
          targetRow = i + 2;
          existing = rowToCustomerInternal_(rows[i]);
          break;
        }
      }

      const cleanCustName = String(c.customerName !== undefined ? c.customerName : (existing ? existing.customerName : '')).trim();
      const cleanPhone = String(c.phone !== undefined ? c.phone : (existing ? existing.phone : '')).trim();
      if (!cleanCustName) return jsonOut_({ status: 'error', message: 'Customer / Business name cannot be empty.' });
      if (!cleanPhone) return jsonOut_({ status: 'error', message: 'Customer phone number cannot be empty.' });

      const rawPin = String(c.accessPin || '').trim();
      if (targetRow > -1) {
        const cleanEmail = c.email !== undefined ? String(c.email || '').trim() : existing.email;
        const cleanNotes = c.defaultNotes !== undefined ? String(c.defaultNotes || '').trim() : existing.defaultNotes;
        const nextStatus = String(c.status || existing.status).trim();
        const finalPinCell = rawPin ? hashSecret_(rawPin) : existing.accessPinHash;
        const mfaEn = c.mfaEnabled !== undefined ? (c.mfaEnabled ? 'TRUE' : 'FALSE') : (existing.mfaEnabled ? 'TRUE' : 'FALSE');
        const mfaMeth = c.mfaMethod ? String(c.mfaMethod).trim() : existing.mfaMethod;
        const totpVal = payload.resetMfa ? '' : existing.totpSecret;
        const mustChange = rawPin ? 'TRUE' : (c.mustChangePassword !== undefined ? (c.mustChangePassword ? 'TRUE' : 'FALSE') : (existing.mustChangePassword ? 'TRUE' : 'FALSE'));

        const nextCreditEn = c.creditEnabled !== undefined ? Boolean(c.creditEnabled) : existing.creditEnabled;
        const nextCreditLimit = c.creditLimit !== undefined && c.creditLimit !== '' ? Math.max(0, Number(c.creditLimit || 0)) : existing.creditLimit;
        const nextCreditTerms = c.creditTermsDays !== undefined && c.creditTermsDays !== '' ? Math.max(1, parseInt(c.creditTermsDays, 10) || 7) : existing.creditTermsDays;

        sheet.getRange(targetRow, 2, 1, 6).setValues([[cleanCustName, cleanPhone, cleanEmail, finalPinCell, nextStatus, cleanNotes]]);
        sheet.getRange(targetRow, 9, 1, 8).setValues([[mfaEn, mfaMeth, totpVal, mustChange, nextCreditEn ? 'TRUE' : 'FALSE', nextCreditLimit, nextCreditTerms, existing.creditUsed]]);

        const cDiffs = [];
        if (existing.customerName !== cleanCustName) cDiffs.push(`Name "${existing.customerName}" -> "${cleanCustName}"`);
        if (existing.phone !== cleanPhone) cDiffs.push(`Phone "${existing.phone}" -> "${cleanPhone}"`);
        if (existing.email !== cleanEmail) cDiffs.push(`Email "${existing.email || 'none'}" -> "${cleanEmail || 'none'}"`);
        if (existing.mfaMethod !== mfaMeth) cDiffs.push(`MFA ${existing.mfaMethod} -> ${mfaMeth}`);
        if (existing.status !== nextStatus) cDiffs.push(`Status ${existing.status} -> ${nextStatus}`);
        if (existing.creditEnabled !== nextCreditEn || existing.creditLimit !== nextCreditLimit || existing.creditTermsDays !== nextCreditTerms) {
          cDiffs.push(`Credit: ${nextCreditEn ? 'Enabled NGN ' + nextCreditLimit + ' (Net ' + nextCreditTerms + 'd)' : 'Disabled'}`);
        }

        const profileEdited = existing.customerName !== cleanCustName || existing.phone !== cleanPhone || existing.email !== cleanEmail || existing.defaultNotes !== cleanNotes || existing.mfaMethod !== mfaMeth || existing.creditEnabled !== nextCreditEn || existing.creditLimit !== nextCreditLimit || existing.creditTermsDays !== nextCreditTerms;
        const auditAction = payload.resetMfa ? 'RESET_CUSTOMER_MFA' : (rawPin ? 'RESET_CUSTOMER_PIN' : (profileEdited ? 'EDIT_CUSTOMER_PROFILE' : 'UPDATE_CUSTOMER'));
        const auditMsg = cDiffs.length > 0 ? `${existing.customerCode}: ${cDiffs.join('; ')}` : `${existing.customerCode} (${cleanCustName}) -> ${nextStatus}`;
        logAudit_(staffSession.fullName, 'Admin', auditAction, auditMsg);
        return jsonOut_({ status: 'success', customerCode: existing.customerCode, plainPin: rawPin || '' });
      } else {
        const finalRawPin = rawPin || String(Math.floor(100000 + Math.random() * 900000));
        const newCode = 'FC-C' + String(100 + lr);
        const initCreditEn = Boolean(c.creditEnabled);
        const initCreditLimit = initCreditEn ? Math.max(0, Number(c.creditLimit || 0)) : 0;
        const initCreditTerms = Math.max(1, parseInt(c.creditTermsDays, 10) || 7);
        sheet.appendRow([
          newCode, cleanCustName, cleanPhone, String(c.email || '').trim(), hashSecret_(finalRawPin),
          c.status || 'Approved', String(c.defaultNotes || '').trim(), new Date().toISOString(),
          'TRUE', String(c.mfaMethod || 'Auto').trim(), '', 'TRUE',
          initCreditEn ? 'TRUE' : 'FALSE', initCreditLimit, initCreditTerms, 0
        ]);
        logAudit_(staffSession.fullName, 'Admin', 'ADD_CUSTOMER', `Registered ${cleanCustName} (${newCode}) — MFA & 1st-login change enabled`);
        return jsonOut_({ status: 'success', customerCode: newCode, plainPin: finalRawPin });
      }
    }

    // --- 11. SAVE SETTINGS ---
    if (action === 'update_device_status') {
      if (staffSession.role !== 'Admin') {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Super Admin can approve, revoke, or reset registered devices.' });
      }
      const deviceId = String(payload.deviceId || '').trim();
      const accountType = String(payload.accountType || '').trim();
      const accountId = String(payload.accountId || '').trim();
      const nextStatus = String(payload.status || '').trim(); // 'Verified' | 'Pending OTP' | 'Revoked'
      if (['Verified', 'Pending OTP', 'Revoked'].indexOf(nextStatus) === -1) {
        return jsonOut_({ status: 'error', message: 'Invalid device status.' });
      }
      const foundDev = findDeviceRow_(deviceId, accountType, accountId);
      if (!foundDev) return jsonOut_({ status: 'error', message: 'Registered device not found.' });
      const nowIso = new Date().toISOString();
      if (payload.deviceName !== undefined && String(payload.deviceName).trim()) {
        foundDev.sheet.getRange(foundDev.rowIndex, 6).setValue(String(payload.deviceName).trim().slice(0, 80));
      }
      foundDev.sheet.getRange(foundDev.rowIndex, 12).setValue(nextStatus);
      if (nextStatus === 'Verified' && !foundDev.rec.otpVerifiedAt) {
        foundDev.sheet.getRange(foundDev.rowIndex, 13).setValue(nowIso);
      }
      if (nextStatus === 'Revoked' && foundDev.rec.accountType === 'Staff') {
        revokeStaffSessions_(foundDev.rec.accountId);
      }
      logAudit_(staffSession.fullName, 'Admin', 'DEVICE_STATUS_UPDATED', `Device ${deviceId} (${foundDev.rec.accountName}) -> ${nextStatus}`);
      return jsonOut_({ status: 'success' });
    }

    if (action === 'save_settings') {
      const sheet = getSettingsSheet_();
      const lr = sheet.getLastRow();
      const existingRows = lr > 1 ? sheet.getRange(2, 1, lr - 1, 2).getValues() : [];
      const rowMap = {};
      existingRows.forEach((r, idx) => { rowMap[String(r[0]).trim()] = idx + 2; });
      const updates = payload.settings || {};
      Object.keys(updates).forEach(k => {
        if (k === 'licenseKey') return; // Protected: update only via signed activate_license_key
        if (rowMap[k]) sheet.getRange(rowMap[k], 2).setValue(String(updates[k]));
        else sheet.appendRow([k, String(updates[k])]);
      });
      logAudit_(staffSession.fullName, 'Admin', 'UPDATE_SETTINGS', 'Updated business, bank or security settings');
      const safeSettings = readSettingsMap_();
      delete safeSettings.licenseKey;
      return jsonOut_({ status: 'success', settings: safeSettings });
    }

    // --- 12. SAVE PRODUCT ---
    if (action === 'save_product') {
      const sheet = getProductsSheet_();
      const lr = sheet.getLastRow();
      const rows = lr > 1 ? sheet.getRange(2, 1, lr - 1, PRODUCT_HEADERS.length).getValues() : [];
      const pr = payload.product;
      let targetRow = -1;
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i][0]) === String(pr.id)) { targetRow = i + 2; break; }
      }
      const activeStr = pr.active ? 'TRUE' : 'FALSE';
      if (targetRow > -1) {
        sheet.getRange(targetRow, 2, 1, 5).setValues([[pr.name, Number(pr.price), pr.tag || '', pr.unit || 'loaf', activeStr]]);
        logAudit_(staffSession.fullName, 'Admin', 'UPDATE_PRODUCT', `${pr.name} -> NGN ${pr.price} (Active: ${activeStr})`);
      } else {
        const newId = pr.id || pr.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        sheet.appendRow([newId, pr.name, Number(pr.price), pr.tag || 'Standard', pr.unit || 'loaf', activeStr]);
        logAudit_(staffSession.fullName, 'Admin', 'ADD_PRODUCT', `Added ${pr.name} at NGN ${pr.price}`);
      }
      return jsonOut_({ status: 'success', products: readProductsList_() });
    }

    // --- 13. SAVE AUTOMATED DATABASE BACKUP CONFIG & INSTALL REAL-TIME TRIGGERS (ADMIN ONLY) ---
    if (action === 'save_backup_config') {
      if (staffSession.role !== 'Admin') {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Super Admin can configure the Automated Database Backup System.' });
      }
      const cfgIn = payload.config || {};
      const hostEmail = String(cfgIn.hostEmail || '').trim();
      const notifyEmails = String(cfgIn.notifyEmails || '').trim();
      const hostRole = String(cfgIn.hostRole || 'Editor').trim() === 'Viewer' ? 'Viewer' : 'Editor';
      const realtimeEnabled = Boolean(cfgIn.realtimeEnabled);
      const schedule = ['every_15m', 'hourly', 'every_6h', 'daily', 'manual'].indexOf(String(cfgIn.schedule || '')) > -1
        ? String(cfgIn.schedule) : 'every_15m';
      const format = ['json_and_xlsx', 'json_only', 'xlsx_only'].indexOf(String(cfgIn.format || '')) > -1
        ? String(cfgIn.format) : 'json_and_xlsx';
      const sendEmail = Boolean(cfgIn.sendEmail);
      const retentionCount = Math.max(5, Math.min(200, parseInt(cfgIn.retentionCount, 10) || 30));
      const externalWebhookUrl = String(cfgIn.externalWebhookUrl || '').trim();

      if (hostEmail && hostEmail.indexOf('@') === -1) {
        return jsonOut_({ status: 'error', message: 'Assigned Host Email must be a valid email address.' });
      }
      if (externalWebhookUrl && !/^https?:\/\//i.test(externalWebhookUrl)) {
        return jsonOut_({ status: 'error', message: 'External Backup Webhook URL must start with https:// or http://.' });
      }

      const sheet = getSettingsSheet_();
      const lr = sheet.getLastRow();
      const existingRows = lr > 1 ? sheet.getRange(2, 1, lr - 1, 2).getValues() : [];
      const rowMap = {};
      existingRows.forEach((r, idx) => { rowMap[String(r[0]).trim()] = idx + 2; });

      const kv = {
        backupHostEmail: hostEmail,
        backupNotifyEmails: notifyEmails,
        backupHostRole: hostRole,
        backupRealtimeEnabled: realtimeEnabled ? 'TRUE' : 'FALSE',
        backupSchedule: schedule,
        backupFormat: format,
        backupSendEmail: sendEmail ? 'TRUE' : 'FALSE',
        backupRetentionCount: String(retentionCount),
        backupExternalWebhookUrl: externalWebhookUrl,
      };
      Object.keys(kv).forEach(k => {
        if (rowMap[k]) sheet.getRange(rowMap[k], 2).setValue(kv[k]);
        else sheet.appendRow([k, kv[k]]);
      });

      if (cfgIn.externalApiKey !== undefined && String(cfgIn.externalApiKey).trim() !== '') {
        PropertiesService.getScriptProperties().setProperty('BACKUP_EXTERNAL_API_KEY', String(cfgIn.externalApiKey).trim());
      } else if (cfgIn.clearExternalApiKey) {
        PropertiesService.getScriptProperties().deleteProperty('BACKUP_EXTERNAL_API_KEY');
      }

      const folder = getOrCreateBackupFolder_();
      let shareNote = '';
      if (hostEmail) {
        shareNote = shareBackupFolderWithHost_(folder, hostEmail, hostRole).note;
      }

      let triggerNote = '';
      try {
        const trigCount = installBackupTriggers_(schedule, realtimeEnabled);
        triggerNote = `${trigCount} automated trigger(s) active`;
      } catch (tErr) {
        triggerNote = 'Trigger setup note: run setupAutomatedBackupSystem() once from Apps Script editor to authorize background triggers';
      }

      logAudit_(staffSession.fullName, 'Admin', 'BACKUP_CONFIG_SAVED', `Host: ${hostEmail || 'Owner Drive'} | Real-Time: ${realtimeEnabled} | Schedule: ${schedule} | External: ${externalWebhookUrl ? 'Yes' : 'No'}`);
      return jsonOut_({
        status: 'success',
        config: readBackupConfig_(),
        shareNote,
        triggerNote,
      });
    }

    // --- 14. RUN INSTANT FULL DATABASE BACKUP NOW (ADMIN ONLY) ---
    if (action === 'run_backup_now') {
      if (staffSession.role !== 'Admin') {
        return jsonOut_({ status: 'error', code: 'FORBIDDEN', message: 'Only Super Admin can trigger manual full database backups.' });
      }
      const res = executeDatabaseBackup_('Manual Instant', staffSession.fullName, staffSession.role, String(payload.notes || '').trim());
      if (res.status !== 'success') {
        return jsonOut_({ status: 'error', message: res.message || 'Backup could not run right now.' });
      }
      return jsonOut_({
        status: 'success',
        record: res.record,
        config: readBackupConfig_(),
      });
    }

    return jsonOut_({ status: 'error', message: 'Unknown POST action: ' + action });
  } catch (err) {
    return jsonOut_({ status: 'error', message: err.message });
  }
}

function sendReadyEmail_(order, customMessage) {
  try {
    const settings = readSettingsMap_();
    const subject = `${settings.businessName || 'Finger Chops Ventures'} — Order ${order.orderId} is Ready for Pickup!`;
    const body = customMessage || (
      `Hello ${order.customerName},\n\n` +
      `Your wholesale order (${order.orderId}) for ${order.totalUnits} loaves (NGN ${Number(order.totalAmount).toLocaleString()}) ` +
      `is now READY FOR PICKUP.\nScheduled Pickup: ${order.pickupDate} at ${order.pickupTime}\n` +
      `Location: ${settings.pickupLocation || 'Dispatch Bay'}\n\nPlease present your Order ID at pickup.`
    );
    MailApp.sendEmail(order.email, subject, body);
    return true;
  } catch (e) {
    return false;
  }
}

function sendTermiiSms_(phone, message) {
  try {
    const props = PropertiesService.getScriptProperties();
    const apiKey = props.getProperty('TERMII_API_KEY');
    const senderId = props.getProperty('TERMII_SENDER_ID') || 'FingerChops';
    if (!apiKey) return false;
    let digits = String(phone).replace(/\D/g, '');
    if (digits.startsWith('0') && digits.length === 11) digits = '234' + digits.slice(1);
    const resp = UrlFetchApp.fetch('https://api.ng.termii.com/api/sms/send', {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ to: digits, from: senderId, sms: message, type: 'plain', channel: 'generic', api_key: apiKey }),
      muteHttpExceptions: true
    });
    return resp.getResponseCode() >= 200 && resp.getResponseCode() < 300;
  } catch (e) {
    return false;
  }
}

function onOrderStatusEdit(e) {
  if (!e || !e.range) return;
  const sheet = e.range.getSheet();
  if (sheet.getName() !== SHEETS.ORDERS) return;
  if (e.range.getColumn() !== 14 || e.range.getRow() <= 1) return;
  if (String(e.value) !== 'Ready for Pickup') return;

  const rowIdx = e.range.getRow();
  const order = rowToOrder_(sheet.getRange(rowIdx, 1, 1, ORDER_HEADERS.length).getValues()[0]);
  const sentChannels = [];
  if (order.email && order.notifyChannels.indexOf('Email') > -1) {
    if (sendReadyEmail_(order, '')) sentChannels.push('Auto-Email');
  }
  if (order.phone && order.notifyChannels.indexOf('SMS') > -1) {
    const smsText = `Finger Chops: Order ${order.orderId} (${order.totalUnits} loaves) is READY FOR PICKUP at ${order.pickupTime}. Present Order ID at dispatch.`;
    if (sendTermiiSms_(order.phone, smsText)) sentChannels.push('Auto-SMS');
  }
  if (sentChannels.length > 0) {
    sheet.getRange(rowIdx, 15).setValue(new Date().toISOString());
    sheet.getRange(rowIdx, 16).setValue(sentChannels.join(' + '));
    logAudit_('Sheet Trigger', 'Automation', 'AUTO_NOTIFY', `${order.orderId} via ${sentChannels.join(' + ')}`);
  }
}


  return { doGet, doPost, setupOneYearLicense };
}
