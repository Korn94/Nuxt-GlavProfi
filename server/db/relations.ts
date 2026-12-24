// server/db/relations.ts
import { relations } from 'drizzle-orm'
import {
  users,
  objects,
  objectGroups,
  materials,
  comings,
  expenses,
  works,
  masters,
  workers,
  foremans,
  subcontractors,
  subcontractAgreements,
  partners,
  partnerLeads,
} from './schema'

export const usersRelations = relations(users, ({ many }) => ({
  masters: many(masters),
  workers: many(workers),
  foremans: many(foremans),
  subcontractors: many(subcontractors),
}))

export const objectsRelations = relations(objects, ({ one, many }) => ({
  group: one(objectGroups, {
    fields: [objects.groupId],
    references: [objectGroups.id],
  }),
  materials: many(materials),
  comings: many(comings),
  expenses: many(expenses),
  works: many(works),
}))

export const objectGroupsRelations = relations(objectGroups, ({ many }) => ({
  objects: many(objects),
}))

export const materialsRelations = relations(materials, ({ one }) => ({
  object: one(objects, {
    fields: [materials.objectId],
    references: [objects.id],
  }),
}))

export const comingsRelations = relations(comings, ({ one }) => ({
  object: one(objects, {
    fields: [comings.objectId],
    references: [objects.id],
  }),
}))

export const expensesRelations = relations(expenses, ({ one }) => ({
  object: one(objects, {
    fields: [expenses.objectId],
    references: [objects.id],
  }),
}))

export const worksRelations = relations(works, ({ one }) => ({
  object: one(objects, {
    fields: [works.objectId],
    references: [objects.id],
  }),
}))

export const foremansRelations = relations(foremans, ({ one }) => ({
  user: one(users, {
    fields: [foremans.userId],
    references: [users.id],
  }),
}))

export const subcontractorsRelations = relations(subcontractors, ({ one, many }) => ({
  user: one(users, {
    fields: [subcontractors.userId],
    references: [users.id],
  }),
  agreements: many(subcontractAgreements),
}))

export const subcontractAgreementsRelations = relations(subcontractAgreements, ({ one }) => ({
  subcontractor: one(subcontractors, {
    fields: [subcontractAgreements.subcontractorId],
    references: [subcontractors.id],
  }),
  object: one(objects, {
    fields: [subcontractAgreements.objectId],
    references: [objects.id],
  }),
}))

export const partnersRelations = relations(partners, ({ one, many }) => ({
  user: one(users, {
    fields: [partners.userId],
    references: [users.id],
  }),
  leads: many(partnerLeads),
}))

export const partnerLeadsRelations = relations(partnerLeads, ({ one }) => ({
  partner: one(partners, {
    fields: [partnerLeads.partnerId],
    references: [partners.id],
  }),
  object: one(objects, {
    fields: [partnerLeads.objectId],
    references: [objects.id],
  }),
}))