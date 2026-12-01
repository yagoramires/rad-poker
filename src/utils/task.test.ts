import { describe, expect, it } from 'vitest'
import { checkTaskInput, parseSubtasks, validateTask } from './task'

describe('parseSubtasks', () => {
  it('splits pasted text into clean lines', () =>
    expect(parseSubtasks(' Tela de login\r\n\r\n\tIntegração com o SSO \n   \nTestes')).toEqual(['Tela de login', 'Integração com o SSO', 'Testes']))
  it('returns an empty list for blank text', () => expect(parseSubtasks('  \n ')).toEqual([]))
})

describe('validateTask', () => {
  it('accepts a valid task', () => expect(validateTask('PLLL-1 Login', ['Tela'])).toBe(null))
  it('counts characters, not bytes', () => expect(validateTask('ç'.repeat(200), ['😀'.repeat(200)])).toBe(null))
  it('rejects a NEL-only title', () => expect(validateTask('\u0085', [])).toBe('Informe o título.'))
  it('requires a title', () => expect(validateTask('   ', [])).toBe('Informe o título.'))
  it('limits the title', () => expect(validateTask('a'.repeat(201), [])).toBe('O título pode ter até 200 caracteres.'))
  it('limits the number of subtasks', () => expect(validateTask('X', Array(31).fill('s'))).toBe('Use até 30 subtarefas.'))
  it('limits each subtask', () => expect(validateTask('X', ['a'.repeat(201)])).toBe('Cada subtarefa pode ter até 200 caracteres.'))
})

describe('checkTaskInput', () => {
  it('validates the parsed lines, ignoring blanks', () => {
    expect(checkTaskInput('T', '\n a \n\n b ')).toEqual({ subtasks: ['a', 'b'], error: null })
    expect(checkTaskInput(' ', 'a').error).toBe('Informe o título.')
    expect(checkTaskInput('T', Array(31).fill('x').join('\n')).error).toBe('Use até 30 subtarefas.')
  })
  it('rejects tasks over the server byte limit', () => {
    const lines = Array(30).fill('😀'.repeat(200)).join('\n')
    expect(checkTaskInput('😀'.repeat(200), lines).error).toBe('A tarefa é grande demais.')
    expect(checkTaskInput('ç'.repeat(200), Array(30).fill('ç'.repeat(200)).join('\n')).error).toBe(null)
  })
})
