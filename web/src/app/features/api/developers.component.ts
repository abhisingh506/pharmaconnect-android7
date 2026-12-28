import { Component, signal } from '@angular/core';

const URL = 'https://pharmaconnect.appslin.com/api/v1/partner';
const BODY = `{
  "requestId": "OS-20261223-000123",
  "to": { "phone": "+919999900003", "name": "Sunil Gupta" },
  "asOn": "2026-12-23",
  "amountDue": 48767.57,
  "ledgerBalance": 47762.57,
  "billCount": 6,
  "bills": [
    { "number": "DN00003", "dueDate": "2026-11-20", "amount": 8200.50 }
  ],
  "previewUrl": "https://me9.in/r-oN86K",
  "fields": { "walletId": "658", "partyCode": "Qk5TWQ==" }
}`;
const CODE: Record<string, string> = {
  cURL: `curl -X POST ${URL}/reminders \\
  -H "Authorization: Bearer pc_live_YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d @reminder.json`,
  'C#': `using System.Net.Http.Headers;
using System.Net.Http.Json;

var http = new HttpClient();
http.DefaultRequestHeaders.Authorization =
    new AuthenticationHeaderValue("Bearer", "pc_live_YOUR_TOKEN");

var reminder = new {
    requestId = "OS-20261223-000123",
    to = new { phone = "+919999900003", name = "Sunil Gupta" },
    asOn = "2026-12-23",
    amountDue = 48767.57m,
    ledgerBalance = 47762.57m,
    billCount = 6,
    bills = new[] { new { number = "DN00003", dueDate = "2026-11-20", amount = 8200.50m } },
    pdf = new {
        fileName = "Outstanding_23_12_2026.pdf",
        base64 = Convert.ToBase64String(File.ReadAllBytes("outstanding.pdf"))
    }
};
var res = await http.PostAsJsonAsync("${URL}/reminders", reminder);
Console.WriteLine((int)res.StatusCode + " " + await res.Content.ReadAsStringAsync());`,
  PHP: `<?php
$reminder = [
  'requestId' => 'OS-20261223-000123',
  'to' => ['phone' => '+919999900003', 'name' => 'Sunil Gupta'],
  'asOn' => '2026-12-23',
  'amountDue' => 48767.57,
  'ledgerBalance' => 47762.57,
  'billCount' => 6,
  'bills' => [['number' => 'DN00003', 'dueDate' => '2026-11-20', 'amount' => 8200.50]],
  'pdf' => ['fileName' => 'Outstanding_23_12_2026.pdf',
            'base64' => base64_encode(file_get_contents('outstanding.pdf'))],
];
$res = file_get_contents('${URL}/reminders', false, stream_context_create(['http' => [
  'method' => 'POST',
  'header' => "Authorization: Bearer pc_live_YOUR_TOKEN\\r\\nContent-Type: application/json",
  'content' => json_encode($reminder),
  'ignore_errors' => true,
]]));
echo $res;`,
  Python: `import base64, json, urllib.error, urllib.request

reminder = {
    "requestId": "OS-20261223-000123",
    "to": {"phone": "+919999900003", "name": "Sunil Gupta"},
    "asOn": "2026-12-23",
    "amountDue": 48767.57,
    "ledgerBalance": 47762.57,
    "billCount": 6,
    "bills": [{"number": "DN00003", "dueDate": "2026-11-20", "amount": 8200.50}],
    "pdf": {"fileName": "Outstanding_23_12_2026.pdf",
            "base64": base64.b64encode(open("outstanding.pdf", "rb").read()).decode()},
}
req = urllib.request.Request("${URL}/reminders", json.dumps(reminder).encode(),
    {"Authorization": "Bearer pc_live_YOUR_TOKEN", "Content-Type": "application/json"})
try:
    res = urllib.request.urlopen(req)
except urllib.error.HTTPError as e:
    res = e
print(res.status, res.read().decode())`,
};

const DISTRIBUTOR = `curl -X POST ${URL}/distributors \\
  -H "Authorization: Bearer pc_erp_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
  "erpId": 1001,
  "name": "Kanpur Pharma Agency",
  "phone": "9811111111",
  "ownerName": "Anil Verma",
  "address": { "city": "Kanpur", "pincode": "208001" },
  "retailers": [
    { "partyCode": "G012", "name": "Verma Medical", "phone": "9822222222" }
  ]
}'`;
const RETAILER = `curl -X POST ${URL}/retailers \\
  -H "Authorization: Bearer pc_erp_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
  "distributorErpId": 1001,
  "partyCode": "G012",
  "name": "Verma Medical",
  "phone": "9822222222",
  "ownerName": "Amit Verma",
  "address": { "line1": "Mall Road", "city": "Kanpur", "pincode": "208001" },
  "erpId": 55,
  "erpLicenceNo": 784512,
  "syncId": "SYNC-99",
  "branch": "Main",
  "contactPerson": "Amit Verma",
  "email": "amit@example.com",
  "businessType": "Retailer",
  "lat": 26.449923,
  "lng": 80.331874,
  "paymentValidity": "2027-03-31",
  "isActive": true
}'`;

const ITEMS = `curl -X POST ${URL}/items \\
  -H "Authorization: Bearer pc_live_YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
  "items": [
    {
      "erpId": 8842,
      "itemCode": "10023",
      "name": "DOLO 650 TAB",
      "pack": "15 TAB",
      "company": "MICRO LABS",
      "salt": "PARACETAMOL 650MG",
      "mrp": 33.60,
      "ptr": 24.00,
      "gstPercent": 5,
      "hsn": "30049069",
      "barcode": "8901234567890",
      "stock": 250,
      "isActive": true
    }
  ]
}'`;
const STOCK = `curl -X POST ${URL}/stock \\
  -H "Authorization: Bearer pc_live_YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
  "updatedAt": "2026-12-24T15:30:00+05:30",
  "items": [
    { "erpId": 8842, "itemCode": "10023", "stock": 180 },
    { "erpId": 8843, "itemCode": "10024", "stock": 0 }
  ]
}'`;

const ERP_FIELDS = [
  ['erpLicenceNo', 'No', 'Licence number of the ERP software. A whole number (int), such as 784512; 0 clears it.'],
  ['syncId', 'No', 'Sync ID in your ERP, up to 36 characters.'],
  ['branch', 'No', 'Branch name or code.'],
  ['contactPerson', 'No', 'Whom to call.'],
  ['email', 'No', 'Email address.'],
  ['businessType', 'No', 'For example Retailer, Wholesaler, Stockist or Hospital.'],
  ['lat, lng', 'No', 'Location, such as 26.449923 and 80.331874. Send both.'],
  ['paymentValidity', 'No', 'Paid until, as 2027-03-31.'],
  ['isActive', 'No', 'true or false. Shown to people; it does not block anything.'],
];

/** Public page for ERP companies. Every field and limit here must match the PartnerApi folder of the Erp module. */
@Component({
  selector: 'pc-developers',
  standalone: true,
  template: `
    <main class="dev-page">
      <header class="dev-head"><a href="/" class="dev-brand"><span class="logo-mark" aria-hidden="true"></span>MargWhatsapp B2B</a><a href="/partner-api.json" download>OpenAPI file</a></header>
      <h1>Connect your ERP to MargWhatsapp B2B</h1>
      <p class="dev-lead">Add distributors, add their retailers already connected to them, keep items and stock up to date, and send outstanding reminders with the PDF into the chemist's chat. All with simple HTTPS calls.</p>

      <h2>1. Get a key</h2>
      <div class="table-wrap"><table class="data dev-fields">
        <thead><tr><th>Key</th><th>Who gives it</th><th>What it does</th></tr></thead>
        <tbody>
          <tr><td><code>pc_erp_…</code></td><td>MargWhatsapp B2B, one for your company</td><td>Adds distributors and their retailers. One fixed key for all your distributors.</td></tr>
          <tr><td><code>pc_live_…</code></td><td>Comes back when you add a distributor. A distributor who is already on MargWhatsapp B2B makes it under <strong>API access</strong>.</td><td>Adds that distributor's retailers, sends their items and stock, and sends reminders</td></tr>
        </tbody>
      </table></div>
      <p>Send the key with every call:</p>
      <pre class="dev-code">Authorization: Bearer pc_live_YOUR_TOKEN</pre>
      <p>The word <code>Bearer</code> and a space must come before the token.</p>
      <p>To test a distributor's token, call <code>GET {{ url }}/me</code>. It returns the distributor's name.</p>

      <h2>2. Add a distributor</h2>
      <p><code>POST {{ url }}/distributors</code> with your company key</p>
      <pre class="dev-code">{{ distributor }}</pre>
      <div class="table-wrap"><table class="data dev-fields">
        <thead><tr><th>Field</th><th>Needed</th><th>What to send</th></tr></thead>
        <tbody>@for (f of distributorFields; track f[0]) { <tr><td><code>{{ f[0] }}</code></td><td>{{ f[1] }}</td><td>{{ f[2] }}</td></tr> }</tbody>
      </table></div>
      <h3>Answer</h3>
      <pre class="dev-code">{{ distributorAnswer }}</pre>
      <p><strong>Save the <code>token</code>.</strong> It comes only once, with 201. Calling again with the same <code>erpId</code> answers 200 without a token and adds nothing twice.</p>
      <p>Lost the token? <code>POST {{ url }}/distributors/&#123;erpId&#125;/token</code> gives a new one and stops the old one.</p>
      <p>To change ERP details later, call again with the same <code>erpId</code> and only the fields that changed. Fields you leave out stay, <code>""</code> clears one. Name, mobile, GSTIN and drug licence are then the distributor's own to change. With the distributor's token, <code>PUT {{ url }}/me</code> does the same.</p>
      <p>The distributor signs in with the mobile number you sent and sees everything there.</p>

      <h2>3. Add retailers</h2>
      <p><code>POST {{ url }}/retailers</code> with your ERP company key. <code>distributorErpId</code> is the <code>erpId</code> you gave the distributor in step 2.</p>
      <p>The distributor's own token (<code>pc_live_…</code>) works too. Then leave out <code>distributorErpId</code>: the token already says who the distributor is.</p>
      <pre class="dev-code">{{ retailer }}</pre>
      <div class="table-wrap"><table class="data dev-fields">
        <thead><tr><th>Field</th><th>Needed</th><th>What to send</th></tr></thead>
        <tbody>@for (f of retailerFields; track f[0]) { <tr><td><code>{{ f[0] }}</code></td><td>{{ f[1] }}</td><td>{{ f[2] }}</td></tr> }</tbody>
      </table></div>
      <p>If the store is already on MargWhatsapp B2B, by GSTIN or by mobile number, it is connected and not made again. Otherwise it is added. Either way your <code>partyCode</code> is linked to it.</p>
      <h3>Answer</h3>
      <pre class="dev-code">{{ retailerAnswer }}</pre>
      <p>The answer also has <code>details</code> with everything saved. To update a customer, call again with the same <code>partyCode</code>. These details are your distributor's own record; other distributors don't see them.</p>
      <p><code>signedIn</code> says if the chemist has opened the app yet. If not, send them <code>inviteUrl</code>, for example on WhatsApp.</p>
      <h3>Many at once, list and unlink</h3>
      <ul class="dev-rules">
        <li><code>POST /retailers/batch</code> with <code>&#123; "distributorErpId": 1001, "retailers": [ … ] &#125;</code> adds up to 100 in one call. Each row gets its own result, so one wrong number doesn't stop the rest.</li>
        <li><code>GET /retailers?distributorErpId=1001&amp;limit=100</code> lists linked retailers. For the next page add <code>after=</code> with the value of <code>next</code>.</li>
        <li><code>DELETE /retailers?distributorErpId=1001&amp;partyCode=G012</code> removes the link, for example when the number was wrong. The chat stays.</li>
      </ul>

      <h2>4. Send the item list</h2>
      <p><code>POST {{ url }}/items</code> with the distributor's token, up to 1,000 items in one call</p>
      <pre class="dev-code">{{ items }}</pre>
      <div class="table-wrap"><table class="data dev-fields">
        <thead><tr><th>Field</th><th>Needed</th><th>What to send</th></tr></thead>
        <tbody>@for (f of itemFields; track f[0]) { <tr><td><code>{{ f[0] }}</code></td><td>{{ f[1] }}</td><td>{{ f[2] }}</td></tr> }</tbody>
      </table></div>
      <p>Send the full list once, then only items that are new or changed. For a changed item, <code>erpId</code> and the changed fields are enough. Fields you leave out stay as they are.</p>
      <h3>Answer</h3>
      <pre class="dev-code">{{ itemsAnswer }}</pre>
      <p>A wrong row doesn't stop the others. <code>row</code> counts from 0.</p>
      <h3>How an item is recognised</h3>
      <ul class="dev-rules">
        <li>With <code>erpId</code>: the item with this ID is updated, even if its code or name changed. If the ID is new, the item is added.</li>
        <li>Without it: the item with this <code>itemCode</code>. If several items have the code, the row is refused with <code>item_code_not_unique</code>.</li>
        <li>Items you sent earlier without an ID get it when you send the same code with <code>erpId</code>. They are not added twice.</li>
      </ul>

      <h2>5. Update stock</h2>
      <p><code>POST {{ url }}/stock</code> with the distributor's token, up to 5,000 items in one call</p>
      <pre class="dev-code">{{ stock }}</pre>
      <h3>Answer</h3>
      <pre class="dev-code">{{ stockAnswer }}</pre>
      <ul class="dev-rules">
        <li><strong>Send the quantity in hand now</strong>, not the quantity sold. If a call fails, send it again: the result is the same.</li>
        <li><strong>One row per item</strong>, with the same <code>erpId</code> as in the item list. Add up its batches first, and leave out expired and blocked batches. If an item comes twice in a call, both rows are refused.</li>
        <li><strong>When to send:</strong> collect the items changed by bills, purchases and returns, and send them together every 30 to 60 seconds. Once a night, send the stock of all items to correct anything missed.</li>
        <li><code>updatedAt</code> is when your ERP read the stock. If an older message arrives after a newer one, it is counted in <code>skipped</code> and the newer stock stays. Without a zone it is read as Indian time.</li>
        <li>Stock below 0 is saved as 0.</li>
        <li><code>item_not_found</code> means the item is new: send it to <code>/items</code> first.</li>
      </ul>
      <p>To check what is saved: <code>GET {{ url }}/items?erpId=8842</code> or <code>?itemCode=10023</code>, or <code>GET {{ url }}/items?limit=1000</code> for all, with <code>after=</code> and the value of <code>next</code> for the next page.</p>

      <h2>6. Send a reminder</h2>
      <p>With the distributor's token.</p>
      <p><code>POST {{ url }}/reminders</code></p>
      <pre class="dev-code">{{ body }}</pre>
      <p>To attach the outstanding PDF, add <code>"pdf": &#123; "fileName": "Outstanding.pdf", "base64": "…" &#125;</code> with the whole file as base64. The code below does this.</p>
      <div class="table-wrap"><table class="data dev-fields">
        <thead><tr><th>Field</th><th>Needed</th><th>What to send</th></tr></thead>
        <tbody>@for (f of fields; track f[0]) { <tr><td><code>{{ f[0] }}</code></td><td>{{ f[1] }}</td><td>{{ f[2] }}</td></tr> }</tbody>
      </table></div>

      <h3>Templates</h3>
      <p>Name the template in <code>template</code>. Each value has a name instead of a number:</p>
      <div class="table-wrap"><table class="data dev-fields">
        <thead><tr><th>newoutfix</th><th>outfixbank1</th><th>Field</th></tr></thead>
        <tbody>@for (t of templateMap; track $index) { <tr><td>{{ t[0] }}</td><td>{{ t[1] }}</td><td><code>{{ t[2] }}</code></td></tr> }</tbody>
      </table></div>
      <p>Leave out what you don't have: its line is not shown.</p>

      <h3>Ready code</h3>
      <div class="dev-tabs" role="tablist">@for (l of langs; track l) { <button type="button" role="tab" class="chip" [class.on]="lang() === l" [attr.aria-selected]="lang() === l" (click)="lang.set(l)">{{ l }}</button> }
        <button type="button" class="link" (click)="copy()">{{ copied() ? 'Copied' : 'Copy' }}</button></div>
      <pre class="dev-code">{{ code[lang()] }}</pre>

      <h3>Answer</h3>
      <pre class="dev-code">{{ answer }}</pre>
      <p>A new reminder answers 201. If the connection drops, send the same request again with the same <code>requestId</code>: you get 200 with <code>"duplicate": true</code>, and the chemist is not messaged twice.</p>

      <h2>7. See if it was read</h2>
      <p><code>GET {{ url }}/reminders/&#123;id&#125;</code> returns the same answer with <code>status</code> as <code>sent</code>, <code>delivered</code> or <code>read</code>.</p>

      <h2>Errors</h2>
      <p>Every error has a <code>code</code> for your program and a <code>detail</code> you can show to the user.</p>
      <div class="table-wrap"><table class="data dev-fields">
        <thead><tr><th>HTTP</th><th>code</th><th>What to do</th></tr></thead>
        <tbody>@for (e of errors; track e[1]) { <tr><td>{{ e[0] }}</td><td><code>{{ e[1] }}</code></td><td>{{ e[2] }}</td></tr> }</tbody>
      </table></div>

      <h2>Rules</h2>
      <ul class="dev-rules">
        <li>A reminder reaches only a store that is already connected to this distributor on MargWhatsapp B2B.</li>
        <li>Up to 120 requests a minute for each key.</li>
        <li>Add only the distributor's real customers, with the owner's own mobile number: whoever has that number sees the store's bills.</li>
        <li>A distributor can delete your token at any time. Your access then ends until they make a new one.</li>
        <li>The distributor's name comes from the token. It can't be changed in the request.</li>
        <li>Call from your server or desktop program. Never put the token in a web page.</li>
      </ul>
    </main>
  `,
})
export class DevelopersComponent {
  protected readonly url = URL;
  protected readonly distributor = DISTRIBUTOR;
  protected readonly retailer = RETAILER;
  protected readonly items = ITEMS;
  protected readonly stock = STOCK;
  protected readonly itemsAnswer = `{ "received": 1, "added": 1, "updated": 0, "failed": 0, "errors": [] }`;
  protected readonly stockAnswer = `{
  "received": 2,
  "updated": 1,
  "skipped": 0,
  "failed": 1,
  "errors": [
    { "row": 1, "erpId": 8843, "itemCode": "10024", "code": "item_not_found", "detail": "This item is not in the list yet. Send it with POST /items first." }
  ]
}`;
  protected readonly itemFields = [
    ['erpId', 'Best sent', "The item's own ID in your ERP. A whole number (int) that never changes and is never used for another item."],
    ['itemCode', 'New items', "The item's code in your ERP, up to 40 characters. Several items may have the same code if each has its erpId. Without erpId it is needed in every row."],
    ['name', 'New items', 'As on the bill, up to 200 characters.'],
    ['pack', 'No', 'Such as 15 TAB or 100 ML.'],
    ['company', 'No', 'Manufacturer.'],
    ['salt', 'No', 'Composition. Chemists can search by it.'],
    ['mrp', 'No', 'MRP in rupees.'],
    ['ptr', 'No', 'Rate to the retailer, without GST. 0 counts as not sent, for mrp too.'],
    ['gstPercent', 'No', 'Such as 5 or 18.'],
    ['hsn', 'No', 'HSN code.'],
    ['barcode', 'No', 'For scanning in the app.'],
    ['stock', 'No', 'Quantity in hand now, in the unit you bill. Later changes go to /stock.'],
    ['isActive', 'No', 'false hides the item from chemists. true if left out.'],
  ];
  protected readonly distributorAnswer = `{
  "erpId": 1001,
  "distributorId": "0193f0a2-5b7c-7c1e-9d3a-2f6b8e4c1a90",
  "name": "Kanpur Pharma Agency",
  "created": true,
  "token": "pc_live_…",
  "qrUrl": "https://pharmaconnect.appslin.com/d/ABCD2345",
  "retailers": { "added": 1, "failed": 0, "results": [ … ] }
}`;
  protected readonly retailerAnswer = `{
  "partyCode": "G012",
  "retailerId": "7c1e0193-5b7c-4f0a-9d3a-8e4c1a902f6b",
  "name": "Verma Medical",
  "created": true,
  "signedIn": false,
  "inviteUrl": "https://pharmaconnect.appslin.com/d/ABCD2345?p=G012"
}`;
  protected readonly distributorFields = [
    ['erpId', 'Yes', 'Your own number for this distributor. A whole number (int), such as 1001. The same when you retry.'],
    ['name', 'Yes', "The firm's name."],
    ['phone', 'Yes', "The owner's 10-digit mobile number. They sign in with it."],
    ['ownerName', 'No', "The owner's name."],
    ['gstin', 'No', 'Must be a valid GSTIN. Leave it out if you are not sure.'],
    ['drugLicenseNo', 'No', 'Drug licence number.'],
    ['address', 'No', 'line1, city, state and pincode.'],
    ...ERP_FIELDS,
    ['retailers', 'No', 'Up to 100 of their retailers, with the fields of step 3.'],
  ];
  protected readonly templateMap = [
    ['1, 8', '1, 13', 'The distributor. It comes from the token, you don\'t send it.'], ['2', '2', 'asOn'], ['3', '3', 'to.name'], ['4', '4', 'bills and billCount'], ['5', '5', 'amountDue'],
    ['6', '6', 'previewUrl'], ['7', '7', 'ledgerBalance'], ['–', '8', 'fields.upiId'], ['–', '9', 'fields.bankName'], ['–', '10', 'fields.accountNo'],
    ['–', '11', 'fields.bankBranch'], ['–', '12', 'fields.ifscCode'], ['–', '14', 'fields.helpline'],
  ];
  protected readonly retailerFields = [
    ['distributorErpId', 'With pc_erp_', 'The erpId of the distributor this retailer buys from. A whole number (int).'],
    ['partyCode', 'Yes', "This customer's code in your ERP, up to 40 characters. One store has one code."],
    ['name', 'Yes', "The store's name."],
    ['phone', 'Yes', "The store owner's 10-digit mobile number."],
    ['ownerName', 'No', "The owner's name."],
    ['erpId', 'No', "This customer's ID in your ERP. A whole number (int); 0 clears it."],
    ['gstin', 'No', 'Finds the right store when one owner has several. Must be valid.'],
    ['drugLicenseNo', 'No', 'Drug licence number.'],
    ['address', 'No', 'line1, city, state and pincode.'],
    ...ERP_FIELDS,
  ];
  protected readonly body = BODY;
  protected readonly code = CODE;
  protected readonly langs = Object.keys(CODE);
  protected readonly lang = signal('cURL');
  protected readonly copied = signal(false);
  protected readonly answer = `{
  "id": "0193f0a2-5b7c-7c1e-9d3a-2f6b8e4c1a90",
  "requestId": "OS-20261223-000123",
  "status": "sent",
  "duplicate": false,
  "to": "Gupta Medical Store",
  "sentAt": "2026-12-23T07:09:00+00:00"
}`;
  protected readonly fields = [
    ['requestId', 'Yes', 'Your own number for this reminder, up to 80 characters. New for each reminder, the same when you retry.'],
    ['to.phone', 'Yes', "The chemist's mobile number, registered on MargWhatsapp B2B."],
    ['amountDue', 'Yes', 'Amount due now, in rupees. Plain number, no commas.'],
    ['to.name', 'No', 'Name after "Dear". If empty, the name on MargWhatsapp B2B is used.'],
    ['to.gstin', 'No', 'Only when one number belongs to several connected stores.'],
    ['asOn', 'No', 'Date of the figures, as 2026-12-23. Today if empty; up to 31 days old.'],
    ['ledgerBalance', 'No', "The chemist's full ledger balance."],
    ['bills', 'No', 'Due bills: number, dueDate and amount. Up to 500.'],
    ['billCount', 'No', 'Number of due bills, if you send only some of them.'],
    ['note', 'No', 'One line from the distributor, up to 300 characters.'],
    ['previewUrl', 'No', 'Link to the details online, such as https://me9.in/r-oN86K. Only websites MargWhatsapp B2B has allowed.'],
    ['fields', 'No', "Your own values for the message and its button. For Marg's Query Now button: walletId and partyCode."],
    ['template', 'No', 'newoutfix, outfixbank1 or standard. Left out: the one the admin chose.'],
    ['queryUrl', 'No', 'The full link for the button, if you prefer to send it whole.'],
    ['pdf', 'No', 'fileName and base64 of the outstanding PDF, up to 5 MB.'],
  ];
  protected readonly errors = [
    ['400', 'invalid_field', 'A value is missing or wrong. detail names the field.'],
    ['400', 'invalid_json', 'The JSON is broken, or a date or number is written wrongly.'],
    ['–', 'item_not_found', 'In errors of /stock. The item is not in the list yet. Send it to /items.'],
    ['–', 'item_twice', 'In errors of /items and /stock. Send one row per item.'],
    ['–', 'item_code_not_unique', 'In errors of /items and /stock. Several items have this code. Send erpId.'],
    ['401', 'invalid_token', 'The key is wrong or was deleted. Get a new one.'],
    ['401', 'wrong_token', 'You sent the company key where the distributor token belongs, or the other way round.'],
    ['403', 'access_ended', 'The distributor deleted your token. Ask them to make a new one under API access.'],
    ['403', 'chat_blocked', 'The chemist is not accepting messages from this distributor.'],
    ['403', 'token_owner_left', 'The person who made the token left the business. Make a new token.'],
    ['404', 'customer_not_connected', 'No connected store has this number. detail has the link the chemist opens to connect.'],
    ['409', 'already_registered', 'This distributor is already on MargWhatsapp B2B. Ask them to make a token under API access.'],
    ['409', 'erp_id_reused', 'This erpId was used for a distributor with another number. Use a new one.'],
    ['409', 'store_already_linked', 'This store is linked to another party code. detail names it.'],
    ['409', 'party_linked', 'This party code is linked to another store. Remove that link first.'],
    ['409', 'gstin_mismatch', 'The store with this number has another GSTIN. Check both.'],
    ['409', 'several_stores', 'One number, several stores. Add the GSTIN: gstin for a retailer, to.gstin for a reminder.'],
    ['409', 'request_id_reused', 'This requestId was used for a different reminder. Use a new one.'],
    ['409', 'in_progress', 'The same request is being sent right now. Try again in 5 seconds.'],
    ['413', 'too_large', 'The request is over 8 MB. Send a smaller PDF.'],
    ['429', 'rate_limited', 'Too many requests. Wait one minute.'],
  ];
  protected copy(): void {
    navigator.clipboard?.writeText(this.code[this.lang()]).then(() => { this.copied.set(true); setTimeout(() => this.copied.set(false), 2000); }, () => {});
  }
}
