"""Builds the sample contracts in samples/. Needs python-docx and LibreOffice. All people and companies are made up."""
import copy, os, re, shutil, subprocess, sys, zipfile
from datetime import datetime
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, Cm

OUT = os.path.join(os.path.dirname(__file__), '..', 'samples')
WHO, WHEN = 'Mara Lindt', '2026-11-18T09:12:00Z'
_id = [100]

def base(title, footer):
    d = Document()
    s = d.styles['Normal']; s.font.name = 'Liberation Serif'; s.font.size = Pt(11); s.paragraph_format.space_after = Pt(7); s.paragraph_format.line_spacing = 1.12
    s.element.rPr.rFonts.set(qn('w:eastAsia'), 'Liberation Serif')
    for sec in d.sections: sec.left_margin = sec.right_margin = Cm(2.6); sec.top_margin = sec.bottom_margin = Cm(2.4)
    p = d.add_paragraph(); r = p.add_run(title); r.bold = True; r.font.size = Pt(17); p.paragraph_format.space_after = Pt(12)
    f = d.sections[0].footer.paragraphs[0]; f.alignment = WD_ALIGN_PARAGRAPH.CENTER; f.add_run(footer + ', page ')
    for t, x in (('begin', None), (None, ' PAGE '), ('separate', None), ('text', '1'), ('end', None)):
        r = f.add_run()._r
        if t == 'text': e = OxmlElement('w:t'); e.text = x
        elif t: e = OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'), t)
        else: e = OxmlElement('w:instrText'); e.set(qn('xml:space'), 'preserve'); e.text = x
        r.append(e)
    return d

def rich(p, text):
    """{-old-}{+new+} become tracked changes, everything else is plain text"""
    for part in re.split(r'(\{-.*?-\}|\{\+.*?\+\})', text):
        if not part: continue
        if part[:2] in ('{-', '{+'):
            kind = 'del' if part[1] == '-' else 'ins'
            box = OxmlElement(f'w:{kind}'); _id[0] += 1
            box.set(qn('w:id'), str(_id[0])); box.set(qn('w:author'), WHO); box.set(qn('w:date'), WHEN)
            r = p.add_run('x')._r; p._p.remove(r); t = r.find(qn('w:t')); r.remove(t)
            n = OxmlElement('w:delText' if kind == 'del' else 'w:t'); n.text = part[2:-2]; n.set(qn('xml:space'), 'preserve'); r.append(n); box.append(r); p._p.append(box)
        else: p.add_run(part)

def body(d, sections):
    for n, (head, items) in enumerate(sections, 1):
        p = d.add_paragraph(); r = p.add_run(f'{n}. {head}'); r.bold = True; p.paragraph_format.space_before = Pt(9); p.paragraph_format.keep_with_next = True
        for m, t in enumerate(items, 1):
            p = d.add_paragraph(); p.paragraph_format.left_indent = Cm(0.9); p.paragraph_format.first_line_indent = Cm(-0.9); rich(p, f'{n}.{m} {t}')

def save(d, name, by, on, tracking):
    d.core_properties.author = d.core_properties.last_modified_by = by; d.core_properties.modified = d.core_properties.created = on; d.core_properties.title = ''; d.core_properties.comments = ''
    if tracking: d.settings.element.insert(0, OxmlElement('w:trackRevisions'))
    path = os.path.join(OUT, name); d.save(path)
    # Fixed dates inside the zip, so building twice gives the same file
    with zipfile.ZipFile(path) as z: parts = [(i.filename, z.read(i)) for i in z.infolist() if i.filename != 'docProps/thumbnail.jpeg']
    parts = [(n, re.sub(rb'<Relationship [^>]*thumbnail[^>]*/>', b'', b) if n == '_rels/.rels' else b) for n, b in parts]
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        for n, b in parts: z.writestr(zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0)), b, zipfile.ZIP_DEFLATED)

WEB = [
 ('The work', [
  'Old Port Solutions (the “Supplier”) shall design and build a website for Harbour Cafe Group (the “Client”) as described in Schedule A.',
  'The Supplier shall deliver the finished website by {D}.',
  'The Client may ask for {R} rounds of changes to each design. Further rounds are charged at the hourly rate.']),
 ('Payment', [
  'The price is AED 78,000. The Client shall pay a deposit of 40% before work starts.',
  'The Client shall pay each invoice within {P} days of receiving it.',
  'If a payment is late, the Client shall pay interest of 1% per month on the unpaid amount.',
  'The deposit is {F} once work has started.']),
 ('Ownership', [
  'When the price has been paid in full, the Supplier {O} transfer all rights in the website to the Client.',
  'The Supplier may show the website in its portfolio{W}.']),
 ('Liability', [
  'The total liability of either party under this Agreement is limited to AED {L}.',
  'Neither party is liable for delays caused by events outside its reasonable control.']),
 ('Ending the contract', [
  '{E} may end this Agreement with 30 days written notice.',
  'Clause 2.3 continues to apply after this Agreement ends.']),
 ('General', [
  '{C}Changes to this Agreement must be in writing and signed by both parties.',
  'This Agreement is governed by the laws of the Emirate of Dubai.']),
]
def web(v): return [(h, [t.format(**v) for t in items]) for h, items in WEB]
SENT = dict(D='1 March 2027', R='two', P='thirty (30)', F='non-refundable', O='shall', W=' after the launch', L='250,000', E='Either party', C='')
# Three polite, marked edits. Six that nobody mentioned.
BACK = dict(D='{-1 March 2027-}{+15 March 2027+}', R='{-two-}{+three+}', P='sixty (60)', F='refundable', O='may', W='{- after the launch-}{+ once the Client has announced it+}', L='25,000', E='The Client', C='')

LEASE = [
 ('Premises', ['The Landlord lets Unit 14, Canal Walk to the Tenant as an office.', 'The Tenant shall not sublet the unit without the prior written consent of the Landlord.']),
 ('Term', ['The lease starts on 1 February 2027 and runs for {T}.', '{N}']),
 ('Rent', ['The yearly rent is AED 96,000, payable in four equal instalments.', 'The Landlord may increase the rent once a year by no more than {I}.', 'Rent is paid to the Landlord at Meridian Bank, account number {A}.']),
 ('Repairs', ['The {X} shall pay for repairs to the air conditioning, plumbing and wiring.', 'The Tenant shall return the unit in the condition it was received in, fair wear and tear excepted.']),
 ('Deposit', ['The Tenant shall pay a deposit of AED 8,000. The Landlord shall return it within 14 {B}days after the lease ends.']),
]
def lease(v): return [(h, [t.format(**v) for t in items]) for h, items in LEASE]
L1 = dict(T='two (2) years', N='The Tenant may renew the lease for one more year by giving 60 days notice.', I='5%', A='0145 2207 8813', X='Landlord', B='')
L2 = dict(T='two (2) years', N='The lease renews automatically for one more year unless the Tenant gives 90 days notice.', I='15%', A='0145 2270 8813', X='Tenant', B='business ')

os.makedirs(OUT, exist_ok=True)
def make(title, footer, sections, name, by, on, tracking=False):
    d = base(title, footer); body(d, sections); save(d, name, by, on, tracking)
make('Website Agreement', 'Website Agreement', web(SENT), 'website-sent.docx', 'Old Port Solutions', datetime(2026, 11, 12, 10, 4), True)
make('Website Agreement', 'Website Agreement', web(BACK), 'website-returned.docx', WHO, datetime(2026, 11, 18, 9, 31))
make('Office Lease', 'Office Lease', lease(L1), 'lease-sent.docx', 'Old Port Solutions', datetime(2026, 12, 1, 9, 0))
make('Office Lease', 'Office Lease', lease(L2), 'lease-returned.docx', 'Canal Walk Lettings', datetime(2026, 12, 3, 16, 20))
if '--pdf' in sys.argv:
    subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', OUT, os.path.join(OUT, 'lease-returned.docx')], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
os.remove(os.path.join(OUT, 'lease-returned.docx'))
