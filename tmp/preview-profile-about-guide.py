from docx import Document
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.platypus import SimpleDocTemplate, Paragraph, PageBreak
from xml.sax.saxutils import escape

source = Document("Profile About Feature Guide.docx")
styles = {
    "Title": ParagraphStyle("Title", fontName="Times-Bold", fontSize=19, leading=23, spaceAfter=9, keepWithNext=True),
    "Heading 1": ParagraphStyle("Heading", fontName="Times-Bold", fontSize=15, leading=17, spaceBefore=12, spaceAfter=6, keepWithNext=True),
    "Normal": ParagraphStyle("Normal", fontName="Times-Roman", fontSize=12, leading=13.2, spaceAfter=6),
    "List Bullet": ParagraphStyle("Bullet", fontName="Times-Roman", fontSize=12, leading=13.2, spaceAfter=6, leftIndent=18, bulletIndent=5),
}
content = []
for p in source.paragraphs:
    if p._p.xpath('.//w:br[@w:type="page"]'):
        content.append(PageBreak())
    elif p.text:
        label = "&#8226;" if p.style.name == "List Bullet" else None
        markup = "".join(f"<b>{escape(r.text)}</b>" if r.bold else escape(r.text) for r in p.runs)
        content.append(Paragraph(markup, styles[p.style.name], bulletText=label))
SimpleDocTemplate("tmp/profile-about-guide-render/layout-preview.pdf", pagesize=(612,792),
    leftMargin=72, rightMargin=72, topMargin=72, bottomMargin=72).build(content)
print(f"Checked {len(source.paragraphs)} Word paragraphs and built a layout preview.")
