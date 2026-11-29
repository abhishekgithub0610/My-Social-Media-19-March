from docx import Document
from docx.oxml.ns import qn
from xml.sax.saxutils import escape
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, PageBreak
from reportlab.lib.enums import TA_LEFT

doc = Document('output/Blog Feature Inventory.docx')
section = doc.sections[0]
pdf = SimpleDocTemplate('tmp/blog-inventory-render/fallback.pdf', pagesize=(section.page_width.pt, section.page_height.pt),
  topMargin=section.top_margin.pt, bottomMargin=section.bottom_margin.pt,
  leftMargin=section.left_margin.pt, rightMargin=section.right_margin.pt)
story=[]
for p in doc.paragraphs:
    if any(br.get(qn('w:type')) == 'page' for br in p._element.iter(qn('w:br'))):
        story.append(PageBreak())
        continue
    style=p.style
    if not p.text: continue
    size=style.font.size.pt
    fmt=style.paragraph_format
    settings=ParagraphStyle(style.name, fontName='Helvetica-Bold' if style.font.bold else 'Helvetica',
        fontSize=size, leading=size*1.18, textColor=colors.HexColor('#'+str(style.font.color.rgb)),
        spaceBefore=fmt.space_before.pt, spaceAfter=fmt.space_after.pt, alignment=TA_LEFT,
        keepWithNext=style.name.startswith('Heading'))
    markup=''.join(('<b>'+escape(r.text)+'</b>') if r.bold else escape(r.text) for r in p.runs)
    story.append(Paragraph(markup, settings))
pdf.build(story)