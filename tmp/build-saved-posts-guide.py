from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml.ns import qn

doc = Document()
s = doc.sections[0]
s.page_width, s.page_height = Inches(8.5), Inches(11)
s.top_margin = s.bottom_margin = s.left_margin = s.right_margin = Inches(1)
for name, size in [('Normal',12),('Title',19),('Heading 1',15),('List Bullet',12)]:
    style = doc.styles[name]
    style.font.name, style.font.size = 'Times New Roman', Pt(size)
    style.font.color.rgb = RGBColor(0,0,0)
    fonts = style.element.get_or_add_rPr().rFonts
    for attr in ('asciiTheme','hAnsiTheme','eastAsiaTheme','cstheme'):
        fonts.attrib.pop(qn('w:'+attr),None)
    style.paragraph_format.space_after = Pt(6)
    style.paragraph_format.line_spacing = 1.1
doc.styles['Heading 1'].paragraph_format.space_before = Pt(12)
for border in doc.styles['Title'].element.xpath('./w:pPr/w:pBdr/w:bottom'):
    border.set(qn('w:val'),'nil')
doc.core_properties.title = 'Saved Posts Feature Guide'
doc.core_properties.author = ''
doc.add_heading('Saved Posts Feature Guide',0)
doc.add_paragraph('Use Saved Posts to bookmark posts and revisit them from your personal profile. Your saved list is tied to your account.')
def section(title, items):
    doc.add_heading(title,1)
    for label, content in items:
        p = doc.add_paragraph(style='List Bullet')
        p.add_run(label + '. ').bold = True
        p.add_run(content)
section('Saving and viewing posts', [
    ('Save a post', 'Open the three-dot menu on an eligible post and choose Save post. A confirmation appears after the post is saved.'),
    ('Open your list', 'Go to your personal profile and select Saved Posts. Posts are listed with the most recently saved first.'),
    ('Use post actions', 'Saved post cards show the author or page, post text, available media, and engagement counts. You can like, comment, or share from the card.'),
    ('Remove a bookmark', 'Choose Remove saved post from the menu on the saved card or in the feed. The bookmark disappears from your list and the original post is preserved.'),
])
section('Account access and visibility', [
    ('Sign-in and account isolation', 'You must sign in to view or change your saved list. Each account has its own bookmarks.'),
    ('Eligible posts', 'You can save your own active posts and active public posts from other authors. If a saved post becomes inaccessible or is moderated out of view, it drops from the list. The bookmark can still be removed.'),
])
section('Loading and recovery', [
    ('Load more', 'The list loads up to 10 posts at a time. Changes from another session do not shift the boundary for posts you have already loaded.'),
    ('Status and retry', 'The screen shows loading, empty, and error states. If Load more fails, loaded posts stay visible and you can try again.'),
    ('Persistent bookmarks', 'Bookmarks survive refreshes and API restarts. The feed indicates when a post is already saved. Repeat or simultaneous saves create at most one bookmark per account and post.'),
])
doc.save('Saved Posts Feature Guide.docx')
