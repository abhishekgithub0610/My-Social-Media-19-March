from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml.ns import qn
from pathlib import Path

doc = Document()
sec = doc.sections[0]
sec.top_margin = Inches(.77)
sec.bottom_margin = Inches(.72)
sec.left_margin = sec.right_margin = Inches(.88)
sec.page_width, sec.page_height = Inches(8.5), Inches(11)

for name, size, shade in [('Normal',11,'202A34'),('Title',31,'000000'),('Heading 1',20,'17385F'),('Heading 2',13,'17385F')]:
    style = doc.styles[name]
    style.font.name = 'Calibri'
    style.font.size = Pt(size)
    style.font.color.rgb = RGBColor.from_string(shade)
    style.font.bold = name != 'Normal'
    style.paragraph_format.space_after = Pt(7)
    style.paragraph_format.space_before = Pt(12 if name.startswith('Heading') else 0)
    style.paragraph_format.line_spacing = 1.13
    if name == 'Title':
        ppr = style.element.get_or_add_pPr()
        border = ppr.find(qn('w:pBdr'))
        if border is not None:
            ppr.remove(border)

def entry(label, body):
    p = doc.add_paragraph()
    p.paragraph_format.keep_together = True
    p.add_run(label + '. ').bold = True
    p.add_run(body)

doc.core_properties.title = 'Blog Feature Inventory'
doc.core_properties.subject = 'Implemented blog features for readers and administrators'
doc.add_paragraph('Blog Feature Inventory', style='Title')
doc.add_paragraph('The blog section gives signed-in readers a way to discover, read, and save published articles. Administrators use the same section to write, preview, schedule, revise, and manage posts.')

doc.add_heading('Reading and discovery', 2)
entry('Home feed', 'Latest Blogs shows up to four recent published posts, with links to individual articles and the full blog list.')
entry('Blog list', 'The responsive two-column layout shows cover photos, category badges, titles, summaries, and publication dates. The sidebar includes Recent posts, Categories, Tags, and Who to follow, with suggestions from the app. The columns stack on smaller screens.')
entry('Search and filters', 'Readers can search titles and summaries and combine a category with a tag. The list supports pagination and clearing filters. The URL preserves the search, filters, and page so readers can share a filtered list or return to it from an article.')
entry('Article pages and links', 'Articles display the cover, title, summary, publication date, categories, tags, and body. Title-based URLs include a stable article ID, so older title-based links and ID-only links continue to work.')
entry('Table of contents', 'HTML articles with at least three usable headings show an On this page menu. Its links take readers to the corresponding headings and support keyboard navigation.')
entry('Related posts', 'One API request returns up to three other published posts. Matching tags carry more weight than matching categories, and more recent posts break score ties.')
entry('Bookmarks', 'Signed-in readers can bookmark articles and remove them from Saved blogs. Bookmarks are stored with the account and sync across devices. Existing browser bookmarks are imported when the reader next opens a bookmark-enabled blog view.')

doc.add_page_break()
doc.add_heading('Authoring and administration', 1)
entry('Manage blogs', 'Admins can find posts by search and filter by Draft, Scheduled, or Published. They can create or edit a post and permanently delete it after confirmation. The API enforces admin permissions for these actions.')
entry('Editor and publishing checklist', 'Admins write a title, summary, and article using plain text or HTML. The live checklist tracks the summary, categories, tags, and cover photo. Categories, tags, and the cover are optional. Publishing requires a title, summary, and article.')
entry('Categories and tags', 'The editor has a fixed multi-select list of 36 categories that loads directly in the form. The API validates selections, and each category works as a separate filter. Admins can add up to eight comma-separated tags and reuse existing tags through suggestions. Empty category and tag sections show admins a link to Manage blogs.')
entry('HTML and accessibility', 'The article renderer supports common formatting, headings, lists, tables, links, and images. It filters scripts, inline event handlers, unsafe URLs, and embeds. The editor flags missing image descriptions and skipped heading levels.')
entry('Cover photos and preview', 'Admins can upload, preview, replace, or remove a cover photo. JPG, PNG, and WebP files up to 5 MB are supported. The article preview renders the selected cover and formatted content before saving or publishing.')
entry('Drafts and autosave', 'Admins can save unfinished work as a private draft. Browser autosave shows the last saved time and can restore unsaved text, formatting, categories, tags, scheduling input, and the selected cover photo on the same device.')
entry('Scheduled publishing', 'Admins choose a date and time in the device time zone. The article and cover stay private until that time. Admins can edit a scheduled post or return it to draft before publication.')
entry('Revision history', 'The history records who made an edit and when. Admins can compare an earlier version with the current post and load its title, summary, body, format, categories, and tags into the editor for review before saving.')

path = Path('output/Blog Feature Inventory.docx')
path.parent.mkdir(exist_ok=True)
doc.save(path)
print(path.resolve())