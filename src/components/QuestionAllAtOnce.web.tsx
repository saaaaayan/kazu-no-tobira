import { questionIdLabel } from '../domain/questionIdLabel';
import { ruby } from './Ruby';
import { QuestionDiagram, WorkedSolution } from './QuestionSupport';
import type { BankQuestion } from '../domain/questionBank';

const head = { margin: '14px 0 4px', fontSize: 14, color: '#305a87' };

/**
 * Everything a child could be shown for one question, without answering it:
 * the hints, both explanations, the mistake messages and the answer. Reading
 * only; it records nothing.
 */
export default function QuestionAllAtOnce({ question, gradeId }: { question: BankQuestion; gradeId: string }) {
  // The grade of the stage it is in: a moved question keeps the id of the grade it left.
  const kana = gradeId === 'e1';
  const hints = question.hints ?? (question.hint ? [question.hint] : []);
  return <div className="kazu-plain" style={{ padding: 16, maxWidth: 760, margin: '0 auto', width: '100%', boxSizing: 'border-box', color: '#172846', lineHeight: 1.8 }}>
    {questionIdLabel(question.id) && <div style={{ fontSize: 11, color: '#526382', textAlign: 'right' }}>{questionIdLabel(question.id)}</div>}
    <p style={{ fontSize: 20, fontWeight: 700, margin: 0, whiteSpace: 'pre-wrap' }}>{ruby(question.question)}</p>
    {question.diagram && <QuestionDiagram story={question.question} diagram={question.diagram} phase="question"/>}
    {question.choices && <p>選択肢：{question.choices.map(choice => <span key={choice} style={{
      display: 'inline-block', border: '1px solid #8495b3', borderRadius: 8, padding: '2px 10px', margin: '0 6px 6px 0',
      background: choice === question.answer ? '#c8ecd5' : '#fff' }}>{ruby(choice)}</span>)}</p>}
    <p style={{ fontWeight: 700 }}>正しい答え：{ruby(String(question.answer))}</p>
    {hints.map((hint, i) => <div key={i}><h4 style={head}>ヒント{i + 1}</h4><div>{ruby(hint)}</div></div>)}
    <h4 style={head}>解説</h4>
    <div style={{ whiteSpace: 'pre-wrap' }}>{ruby(question.explanation)}</div>
    {question.solutionFigure && <QuestionDiagram story={question.question} diagram={question.solutionFigure} phase="solution"/>}
    <h4 style={head}>くわしい解説</h4>
    <WorkedSolution kana={kana} question={question}/>
    {(question.mistakes?.length ?? 0) > 0 && <><h4 style={head}>まちがえた答えごとの表示</h4>
      <ul style={{ margin: 0, paddingLeft: 20 }}>{question.mistakes!.map(mistake =>
        <li key={mistake.answer ?? mistake.explanation}>{mistake.answer === undefined ? 'そのほか' : <>「{ruby(mistake.answer)}」と答えたとき</>}：{ruby(mistake.explanation)}</li>)}</ul></>}
  </div>;
}
