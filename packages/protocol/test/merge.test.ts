import { describe, expect, it } from 'vitest';
import { threeWayMerge } from '../src/index.js';

describe('3-way text merge engine', () => {
  it('handles trivial unchanged or identical cases cleanly', () => {
    expect(threeWayMerge('a\nb\n', 'a\nb\n', 'a\nb\n')).toEqual({
      merged: 'a\nb\n',
      hasConflict: false,
      conflictCount: 0,
    });
    expect(threeWayMerge('a\nb\n', 'a\nb\n', 'a\nc\n')).toEqual({
      merged: 'a\nc\n',
      hasConflict: false,
      conflictCount: 0,
    });
    expect(threeWayMerge('a\nb\n', 'x\nb\n', 'a\nb\n')).toEqual({
      merged: 'x\nb\n',
      hasConflict: false,
      conflictCount: 0,
    });
    expect(threeWayMerge('a\nb\n', 'same\n', 'same\n')).toEqual({
      merged: 'same\n',
      hasConflict: false,
      conflictCount: 0,
    });
  });

  it('silently merges non-overlapping edits in different paragraphs', () => {
    const base = [
      '# Project Plan',
      '',
      'Section 1: original text',
      '',
      'Section 2: shared context',
      '',
      'Section 3: original footer',
      '',
    ].join('\n');

    const local = [
      '# Project Plan',
      '',
      'Section 1: edited on Desktop',
      '',
      'Section 2: shared context',
      '',
      'Section 3: original footer',
      '',
    ].join('\n');

    const remote = [
      '# Project Plan',
      '',
      'Section 1: original text',
      '',
      'Section 2: shared context',
      '',
      'Section 3: edited on iPhone',
      'Extra mobile bullet',
      '',
    ].join('\n');

    const res = threeWayMerge(base, local, remote);
    expect(res.hasConflict).toBe(false);
    expect(res.conflictCount).toBe(0);
    expect(res.merged).toBe(
      [
        '# Project Plan',
        '',
        'Section 1: edited on Desktop',
        '',
        'Section 2: shared context',
        '',
        'Section 3: edited on iPhone',
        'Extra mobile bullet',
        '',
      ].join('\n'),
    );
  });

  it('converges cleanly when both sides make the exact same edit on the same line', () => {
    const base = 'line 1\nTODO: buy milk\nline 3\n';
    const local = 'line 1\nDONE: buy milk\nline 3\n';
    const remote = 'line 1\nDONE: buy milk\nline 3\n';

    const res = threeWayMerge(base, local, remote);
    expect(res.hasConflict).toBe(false);
    expect(res.merged).toBe('line 1\nDONE: buy milk\nline 3\n');
  });

  it('detects same-line conflict and preserves both sides with zero dropped characters', () => {
    const base = '# 会议纪要\n时间：周三\n内容：待定\n结尾\n';
    const local = '# 会议纪要\n时间：周四上午10点\n内容：待定\n结尾\n';
    const remote = '# 会议纪要\n时间：周五下午3点\n内容：已确认方案B\n结尾\n';

    const res = threeWayMerge(base, local, remote);
    expect(res.hasConflict).toBe(true);
    expect(res.conflictCount).toBe(1);
    expect(res.merged).toContain('<<<<<<< LOCAL');
    expect(res.merged).toContain('时间：周四上午10点');
    expect(res.merged).toContain('=======');
    expect(res.merged).toContain('时间：周五下午3点');
    expect(res.merged).toContain('内容：已确认方案B');
    expect(res.merged).toContain('>>>>>>> REMOTE');
    expect(res.merged).toContain('# 会议纪要');
    expect(res.merged).toContain('结尾');
  });

  it('merges non-conflicting regions while marking conflicting region in same document', () => {
    const base = 'A\nB\nC\nD\nE\n';
    const local = 'A-local\nB\nC-local\nD\nE\n';
    const remote = 'A\nB\nC-remote\nD\nE-remote\n';

    const res = threeWayMerge(base, local, remote);
    expect(res.hasConflict).toBe(true);
    expect(res.conflictCount).toBe(1);
    expect(res.merged).toContain('A-local\n');
    expect(res.merged).toContain('C-local\n');
    expect(res.merged).toContain('C-remote\n');
    expect(res.merged).toContain('E-remote\n');
  });

  it('flags modify-vs-delete conflict without losing modified text', () => {
    const base = 'keep\ntarget line\nend\n';
    const local = 'keep\ntarget line updated\nend\n';
    const remote = 'keep\nend\n';

    const res = threeWayMerge(base, local, remote);
    expect(res.hasConflict).toBe(true);
    expect(res.merged).toContain('target line updated');
  });

  it('handles divergent insertions at the same location as a conflict preserving both', () => {
    const base = 'header\nfooter\n';
    const local = 'header\nlocal paragraph\nfooter\n';
    const remote = 'header\nremote paragraph\nfooter\n';

    const res = threeWayMerge(base, local, remote);
    expect(res.hasConflict).toBe(true);
    expect(res.merged).toContain('local paragraph');
    expect(res.merged).toContain('remote paragraph');
  });
});
