import json, re
from collections import OrderedDict

qs = json.load(open('data/questions.json', encoding='utf-8'))

def esc(s):
    if s is None: return 'NULL'
    return "'" + str(s).replace("'", "''") + "'"

def arr_int(a):
    return "'{" + ",".join(str(int(x)) for x in (a or [])) + "}'"
def arr_txt(a):
    return "'{" + ",".join('"' + str(x).replace('"','\\"') + '"' for x in (a or [])) + "}'"

# subjects from trades
subjects = OrderedDict()
for q in qs:
    subjects[q['trade_id']] = q['trade_name']
colors = {'trade-1':'#4f46e5','trade-3':'#0891b2','trade-4':'#059669'}
icons  = {'trade-1':'⚡','trade-3':'🖥️','trade-4':'🌐'}
en_names = {'trade-1':'IoT Basics-1','trade-3':'IoT Basics-3','trade-4':'IoT Basics-4'}

lines = []
lines.append("-- Auto-generated seed from data/questions.json (Vocational-Intelligence bank, 727 Qs)")
lines.append("-- Regenerate: python3 scripts/gen_seed.py")
lines.append("begin;")
for i,(sid,name) in enumerate(subjects.items()):
    lines.append(f"insert into public.subjects(id,name_bn,name_en,code,color,icon,sort_order) values ({esc(sid)},{esc(name)},{esc(en_names.get(sid,''))},{esc(sid)},{esc(colors.get(sid,'#4f46e5'))},{esc(icons.get(sid,'📚'))},{i}) on conflict (id) do update set name_bn=excluded.name_bn;")

chapters = OrderedDict()
for q in qs:
    cid = f"{q['trade_id']}-ch{q['chapter_num']}"
    chapters[cid] = (q['trade_id'], q['chapter_num'], q['chapter'])
for cid,(sid,num,title) in chapters.items():
    lines.append(f"insert into public.chapters(id,subject_id,chapter_num,title_bn,sort_order) values ({esc(cid)},{esc(sid)},{num},{esc(title)},{num}) on conflict (id) do update set title_bn=excluded.title_bn;")

# question batches of 60
B=60
batches=[]
for i in range(0,len(qs),B):
    chunk=qs[i:i+B]
    rows=[]
    for q in chunk:
        cid=f"{q['trade_id']}-ch{q['chapter_num']}"
        alt=json.dumps(q.get('alternatives') or [], ensure_ascii=False)
        rows.append("(" + ",".join([
            esc(q['id']), esc(q['trade_id']), esc(cid), str(q.get('chapter_num') or 'NULL'),
            esc(q.get('section')), esc(q.get('base_type')), 'true' if q.get('is_extra') else 'false',
            str(q.get('q_no') or 'NULL'), esc(q.get('question')), 'NULL','NULL','NULL',
            esc(alt)+'::jsonb', arr_int(q.get('board_years'))+'::int[]', str(q.get('board_count') or 0),
            str(q.get('importance_score') or 0), esc(q.get('importance_tier') or 'normal'),
            arr_txt(q.get('topic_tags'))+'::text[]', esc('bank'), 'true'
        ]) + ")")
    sql=("insert into public.questions(id,subject_id,chapter_id,chapter_num,section,base_type,is_extra,q_no,question_bn,question_en,answer_bn,answer_en,alternatives,board_years,board_count,importance_score,importance_tier,topic_tags,source,is_published) values\n"
         + ",\n".join(rows) + "\non conflict (id) do nothing;")
    batches.append(sql)
    lines.append(sql)
lines.append("commit;")
open('supabase/seed.sql','w',encoding='utf-8').write("\n".join(lines))
import os
os.makedirs('supabase/seed_batches',exist_ok=True)
for i,b in enumerate(batches):
    open(f'supabase/seed_batches/batch_{i:02d}.sql','w',encoding='utf-8').write(b)
print(f"subjects={len(subjects)} chapters={len(chapters)} questions={len(qs)} batches={len(batches)}")
print("batch sizes KB:", [round(len(b)/1024) for b in batches])
