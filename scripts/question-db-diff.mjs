// What of an import the database does not have yet, so that a release sends only that (ops C65).
// The comparison is with the rows the import would write, not with the last release: a database that was
// edited or restored in between gets the same rows as a full import would give it.
const ns = 'question_catalog';
const list = (columns, from) => `(select coalesce(jsonb_agg(jsonb_build_array(${columns})), '[]') from ${from})`;

// One read-only query that answers, as one text, everything diffImport needs.
export const stateQuery = (curriculumId, release) => `select jsonb_build_object(
  'curriculum', exists (select 1 from ${ns}.curricula where id = '${curriculumId}'),
  'islands', ${list('id, title, name, position, curriculum_id', `${ns}.islands`)},
  'units', ${list('id, name, position', `${ns}.units`)},
  'stages', ${list('id, title, child_title, unit, skill, round_size, beta_target, unit_id, position', `${ns}.stages`)},
  'ranges', ${list('test_stage_id, source_stage_id', `${ns}.test_ranges where version = 1`)},
  'questions', ${list('q.id, q.fingerprint, q.stage_id, q.active, v.whole_number, v.exposed',
    `${ns}.questions q left join ${ns}.versions v on v.fingerprint = q.fingerprint`)},
  'publications', ${list('p.stage_id, p.question_id, v.fingerprint',
    `${ns}.publications p left join ${ns}.versions v on v.question_id = p.question_id and v.version_id = p.version_id`)},
  'stageQuestions', ${list('question_id, stage_id', `${ns}.stage_questions where usage = 'play'`)},
  'stageSkills', ${list('stage_id, skill_id', `${ns}.stage_skills`)},
  'shown', ${list('stage_id', `${ns}.publication_states where state <> 'hidden'`)},
  'released', exists (select 1 from ${ns}.releases where id = '${release}'))::text;`;

const key = values => JSON.stringify(values);
const keys = rows => new Set(rows.map(key));
// The rows whose written columns differ from the row of the same id, or have none.
const changed = (rows, have, columns) => {
  const old = new Map(have.map(row => [row[0], key(row)]));
  return rows.filter(row => old.get(row.id) !== key(columns(row)));
};

export function diffImport({ curriculumId, islands, units, stages, ranges, questions }, have) {
  const info = {
    islands: changed(islands, have.islands, i => [i.id, i.title, i.name, i.position, curriculumId]),
    units: changed(units, have.units, u => [u.id, u.name, u.position]),
    stages: changed(stages, have.stages, s => [s.id, s.title, s.title, s.unit, s.skill, s.size, s.beta, s.unit_id, s.position]),
  };
  const haveRanges = keys(have.ranges);
  info.ranges = ranges.filter(r => !haveRanges.has(key([r.test, r.source])));
  const infoChanged = !have.curriculum || Object.values(info).some(rows => rows.length);

  const stored = new Map(have.questions.map(row => [row[0], row]));
  const published = new Map(have.publications.map(([stage, id, fp]) => [key([stage, id]), fp]));
  const stageQuestions = keys(have.stageQuestions);
  const stageSkills = keys(have.stageSkills);
  const send = questions.filter(q => {
    const [, fp, stage, , whole, exposed] = stored.get(q.id) ?? [];
    return fp !== q.fp || stage !== q.stage || whole !== q.whole || exposed !== 'yes'
      || published.get(key([q.stage, q.id])) !== q.fp
      || !stageQuestions.has(key([q.id, q.stage]))
      || (q.skill !== '' && !stageSkills.has(key([q.stage, q.skill])));
  });

  const draft = id => id.startsWith('draft:toc.');
  const itemStages = new Set(questions.map(q => q.stage));
  const items = keys(questions.map(q => [q.stage, q.id]));
  const ids = new Set(questions.map(q => q.id));
  // Drafts that moved or left: no longer shown at the old stage, and out of use when gone.
  const stale = have.publications.filter(([stage, id]) => draft(id) && itemStages.has(stage) && !items.has(key([stage, id])))
    .map(([stage_id, question_id]) => ({ stage_id, question_id }));
  // Publications of drafts that are not in the list stay out of the record of this release.
  const skip = have.publications.filter(([stage, id]) => draft(id) && !items.has(key([stage, id])))
    .map(([stage_id, question_id]) => ({ stage_id, question_id }));
  const off = have.questions.filter(([id, , , active]) => active && draft(id) && !ids.has(id)).map(([id]) => id);
  const shown = new Set(have.shown.map(([stage]) => stage));
  const show = [...itemStages].filter(stage => !shown.has(stage));

  // A database without this release (restored from another environment) gets its record even if nothing else differs.
  const publish = Boolean(send.length || stale.length || off.length || show.length || !have.released);
  return { info: infoChanged ? info : null, send, stale, skip, off, show, publish };
}
