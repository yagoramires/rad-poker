import { describe, expect, it } from 'vitest'
import { parseSubtasks, validateTask } from './task'

describe('parseSubtasks', () => {
  it('splits pasted text into clean lines', () =>
    expect(parseSubtasks(' Tela de login\r\n\r\n\tIntegração com o SSO \n   \nTestes')).toEqual(['Tela de login', 'Integração com o SSO', 'Testes']))
  it('returns an empty list for blank text', () => expect(parseSubtasks('  \n ')).toEqual([]))
})

describe('validateTask', () => {
  it('accepts a valid task', () => expect(validateTask('PLLL-1 Login', ['Tela'])).toBe(null))
  it('counts characters, not bytes', () => expect(validateTask('ç'.repeat(200), ['😀'.repeat(200)])).toBe(null))
  it('requires a title', () => expect(validateTask('   ', [])).toBe('Informe o título.'))
  it('limits the title', () => expect(validateTask('a'.repeat(201), [])).toBe('O título pode ter até 200 caracteres.'))
  it('limits the number of subtasks', () => expect(validateTask('X', Array(31).fill('s'))).toBe('Use até 30 subtarefas.'))
  it('limits each subtask', () => expect(validateTask('X', ['a'.repeat(201)])).toBe('Cada subtarefa pode ter até 200 caracteres.'))
})
