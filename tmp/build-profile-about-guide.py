from pathlib import Path
from docx import Document
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

doc = Document()
section = doc.sections[0]
section.page_width, section.page_height = Inches(8.5), Inches(11)
section.top_margin = section.bottom_margin = section.left_margin = section.right_margin = Inches(1)
for style in doc.styles:
    if style.type in (WD_STYLE_TYPE.PARAGRAPH, WD_STYLE_TYPE.CHARACTER):
        style.font.name = "Times New Roman"
        style.font.color.rgb = RGBColor(0, 0, 0)
        fonts = style.element.xpath("./w:rPr/w:rFonts")
        for font in fonts:
            for attribute in ("asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"):
                font.attrib.pop(qn("w:" + attribute), None)
normal = doc.styles["Normal"]
normal.font.size = Pt(12)
normal.paragraph_format.space_after = Pt(6)
normal.paragraph_format.line_spacing = 1.1
title = doc.styles["Title"]
title.font.size = Pt(19)
title.font.bold = True
title.paragraph_format.space_after = Pt(9)
for border in title.element.xpath("./w:pPr/w:pBdr/w:bottom"):
    border.set(qn("w:val"), "nil")
for name, size in (("Heading 1", 15), ("Heading 2", 13)):
    style = doc.styles[name]
    style.font.size = Pt(size)
    style.font.bold = True
    style.paragraph_format.space_before = Pt(12)
    style.paragraph_format.space_after = Pt(6)
    style.paragraph_format.keep_with_next = True
footer = section.footer.paragraphs[0]
footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
field = OxmlElement("w:fldSimple")
field.set(qn("w:instr"), "PAGE")
footer._p.append(field)
doc.core_properties.title = "Profile About Feature Guide"
doc.core_properties.subject = "User workflows and implementation reference"
doc.core_properties.author = "My Social Media"

def p(text):
    doc.add_paragraph(text)

def h(text):
    doc.add_heading(text, 1)

def bullet(label, text):
    paragraph = doc.add_paragraph(style="List Bullet")
    paragraph.add_run(label + " ").bold = True
    paragraph.add_run(text)

doc.add_heading("Profile About Feature Guide", 0)
p("Open your profile and select About to view your profile information, update personal details, and manage your work experience. The About tab stays within the profile layout, with the profile header and other tabs available as you work.")

h("Profile information")
bullet("Overview, birthday, and email.", "The Overview shows your bio. Use the three-dot menu beside Overview, Born, or Email and choose Edit to open Account Settings.")
bullet("Location, relationship status, and education.", "Use Edit details to update all three. Add location and Add education open the editor at the missing field. For a populated field, its Edit button opens the editor with the existing value selected.")
bullet("Job title and workplace.", "The most recent experience with an open end date supplies both fields. Add workplace opens a new experience. Edit workplace opens the entry currently supplying the displayed role and company.")

h("Experience")
p("In the Experience card, use the plus button to add an entry. Enter a company, role, and start date. Leave the end date blank for a current role. Entries appear newest start date first and show the company, role, and date range.")
p("Use Edit to revise an entry or Remove to delete it after confirming. Saving or removing a current role refreshes the job title and workplace in Profile Info.")
p("The start date cannot be in the future. An end date must be on or after the start date. The editor shows API validation messages beside the relevant input. Other save failures show a general error and leave the draft open.")

h("Closing an editor")
p("Cancel, the close button, Escape, and a backdrop click check for unsaved changes. If you changed a value, choose Keep editing to preserve the draft or Discard changes to close without saving. An unchanged draft, including one you reverted to its original values, closes immediately.")

doc.add_page_break()
h("Interests and sidebar cards")
bullet("Interests.", "The card displays your saved interests. Manage interests opens the existing interests settings. The card shows loading, empty, or error feedback when applicable.")
bullet("About summary.", "The sidebar summarizes the available bio, birthday, and email.")
bullet("Photos.", "The gallery shows up to six thumbnails initially, including the profile picture when available. Select a thumbnail to open the image viewer. When more photos are available, use See all photos to expand the gallery and Load more photos to fetch another page. Retry reattempts a failed load.")

h("Saving and access")
p("A successful save closes the editor and refreshes the displayed data. A failed save keeps the entered values and any validation feedback available for correction or retry. The About section currently uses the refreshed values as its success feedback.")
p("The signed-in profile owner manages additional profile details and experience. The API scopes reads and writes to that account, and experience updates and removals require a matching owner and entry.")

h("Implementation reference")
bullet("Frontend.", "Next.js App Router serves /profile/user/about. The previous /profile/about route redirects there. React Query shares About data across the profile cards and refreshes it after changes.")
bullet("Backend.", "The authenticated /api/users/me/about controller sends a read query and four write commands through MediatR. Handlers validate and normalize input, and a repository handles EF Core persistence.")
bullet("Database.", "The AddProfileAbout migration adds location, relationship status, and education to user records and creates the ProfileExperiences table. The migration was verified on a dedicated SQL Server test database.")
bullet("Regression coverage.", "Headless Chromium and live API checks covered desktop and mobile editing, reload persistence, draft protection, date validation, and cross-account ownership.")

doc.save(Path("Profile About Feature Guide.docx"))
