import { Request, Response } from 'express';
import { DocumentController } from '../documentController';
import { logger } from '../../../utils/logger';
import * as projectAccess from '../../../utils/projectAccess';

jest.mock('../../../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('../../../utils/projectAccess');

describe('DocumentController', () => {
  let controller: DocumentController;
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockSupabase: any;
  let mockFrom: any;

  const mockUserId = 'user-123';
  const mockProjectId = 'project-789';

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new DocumentController();

    mockFrom = {
      select: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      like: jest.fn().mockReturnThis(),
      single: jest.fn(),
      maybeSingle: jest.fn(),
    };

    mockSupabase = {
      from: jest.fn().mockReturnValue(mockFrom),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    mockReq = {
      user: { id: mockUserId, email: 'test@example.com' },
      supabase: mockSupabase,
      params: {},
      body: {},
    };
  });

  describe('list', () => {
    beforeEach(() => {
      mockReq.params = { projectId: mockProjectId };
    });

    it('should list documents successfully', async () => {
      const mockProject = { id: mockProjectId };
      const mockDocuments = [
        {
          id: 'doc-1',
          project_id: mockProjectId,
          title: 'Document 1',
          slug: 'document-1',
          created_by: mockUserId,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-02T00:00:00Z',
          document_versions: [{ version_number: 3 }, { version_number: 2 }],
        },
        {
          id: 'doc-2',
          project_id: mockProjectId,
          title: 'Document 2',
          slug: 'document-2',
          created_by: mockUserId,
          created_at: '2024-01-03T00:00:00Z',
          updated_at: '2024-01-04T00:00:00Z',
          document_versions: [{ version_number: 1 }],
        },
      ];

      mockFrom.single.mockResolvedValue({ data: mockProject, error: null });
      mockFrom.eq.mockResolvedValue({ data: mockDocuments, error: null });

      (projectAccess.canAccessProject as jest.Mock).mockResolvedValue(true);

      await controller.list(mockReq as Request, mockRes as Response);

      expect(mockSupabase.from).toHaveBeenCalledWith('projects');
      expect(mockSupabase.from).toHaveBeenCalledWith('documents');
      expect(projectAccess.canAccessProject).toHaveBeenCalledWith(
        mockSupabase,
        mockUserId,
        mockProjectId
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({
            id: 'doc-1',
            title: 'Document 1',
            latest_version: 3,
          }),
          expect.objectContaining({
            id: 'doc-2',
            title: 'Document 2',
            latest_version: 1,
          }),
        ]),
      });
    });

    it('should return 401 when user is not authenticated', async () => {
      mockReq.user = undefined;

      await controller.list(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Unauthorized',
        message: 'User authentication required',
      });
    });

    it('should return 400 when project ID is missing', async () => {
      mockReq.params = {};

      await controller.list(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Bad request',
        message: 'Project ID is required',
      });
    });

    it('should return 404 when project not found', async () => {
      mockFrom.single.mockResolvedValue({ data: null, error: { code: 'PGRST116' } });

      await controller.list(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Not found',
        message: 'Project not found',
      });
    });

    it('should return 403 when user lacks project access', async () => {
      mockFrom.single.mockResolvedValue({ data: { id: mockProjectId }, error: null });
      (projectAccess.canAccessProject as jest.Mock).mockResolvedValue(false);

      await controller.list(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Forbidden',
        message: 'You do not have permission to view this project',
      });
    });

    it('should handle documents with no versions', async () => {
      const mockProject = { id: mockProjectId };
      const mockDocuments = [
        {
          id: 'doc-1',
          project_id: mockProjectId,
          title: 'New Document',
          slug: 'new-document',
          created_by: mockUserId,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
          document_versions: [],
        },
      ];

      mockFrom.single.mockResolvedValue({ data: mockProject, error: null });
      mockFrom.eq.mockResolvedValue({ data: mockDocuments, error: null });
      (projectAccess.canAccessProject as jest.Mock).mockResolvedValue(true);

      await controller.list(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({
            id: 'doc-1',
            latest_version: 0,
          }),
        ]),
      });
    });
  });

  describe('create', () => {
    beforeEach(() => {
      mockReq.params = { projectId: mockProjectId };
      mockReq.body = {
        title: 'New Document',
        content: 'Initial content',
      };
    });

    it('should create document with auto-generated slug', async () => {
      const mockProject = { id: mockProjectId };
      const mockDocument = {
        id: 'doc-new',
        project_id: mockProjectId,
        title: 'New Document',
        slug: 'new-document',
        created_by: mockUserId,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      };

      const mockVersion = {
        id: 'version-1',
        document_id: 'doc-new',
        version_number: 1,
        content: 'Initial content',
        created_by: mockUserId,
        created_at: '2024-01-01T00:00:00Z',
      };

      mockFrom.single
        .mockResolvedValueOnce({ data: mockProject, error: null })
        .mockResolvedValueOnce({ data: mockDocument, error: null })
        .mockResolvedValueOnce({ data: mockVersion, error: null });

      mockFrom.eq.mockResolvedValue({ data: [], error: null }); // No existing slugs

      (projectAccess.canEditProject as jest.Mock).mockResolvedValue(true);

      await controller.create(mockReq as Request, mockRes as Response);

      expect(mockSupabase.from).toHaveBeenCalledWith('documents');
      expect(mockSupabase.from).toHaveBeenCalledWith('document_versions');
      expect(mockFrom.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          project_id: mockProjectId,
          title: 'New Document',
          slug: expect.stringMatching(/new-document/),
          created_by: mockUserId,
        })
      );
      expect(mockRes.status).toHaveBeenCalledWith(201);
    });

    it('should return 403 when user cannot edit project', async () => {
      mockFrom.single.mockResolvedValue({ data: { id: mockProjectId }, error: null });
      (projectAccess.canEditProject as jest.Mock).mockResolvedValue(false);

      await controller.create(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Forbidden',
        message: 'You do not have permission to create documents in this project',
      });
    });

    it('should handle slug collisions by appending numbers', async () => {
      const mockProject = { id: mockProjectId };
      mockFrom.single.mockResolvedValue({ data: mockProject, error: null });

      // First attempt: slug exists
      mockFrom.eq
        .mockResolvedValueOnce({ data: [{ slug: 'new-document' }], error: null })
        .mockResolvedValueOnce({ data: [{ slug: 'new-document' }], error: null });

      (projectAccess.canEditProject as jest.Mock).mockResolvedValue(true);

      // Mock insert to return unique violation on first try
      mockFrom.single
        .mockResolvedValueOnce({ data: null, error: { code: '23505' } })
        .mockResolvedValueOnce({
          data: {
            id: 'doc-new',
            slug: 'new-document-2',
            title: 'New Document',
          },
          error: null,
        });

      await controller.create(mockReq as Request, mockRes as Response);

      // Should attempt with incremented slug
      expect(mockFrom.insert).toHaveBeenCalled();
    });
  });

  describe('update', () => {
    const mockDocId = 'doc-123';

    beforeEach(() => {
      mockReq.params = { projectId: mockProjectId, documentId: mockDocId };
      mockReq.body = {
        title: 'Updated Title',
        content: 'Updated content',
      };
    });

    it('should update document and create new version', async () => {
      const mockDocument = {
        id: mockDocId,
        project_id: mockProjectId,
        title: 'Original Title',
        slug: 'original-title',
      };

      const mockVersion = {
        id: 'version-2',
        document_id: mockDocId,
        version_number: 2,
        content: 'Updated content',
      };

      mockFrom.single
        .mockResolvedValueOnce({ data: mockDocument, error: null })
        .mockResolvedValueOnce({ data: { version_number: 1 }, error: null })
        .mockResolvedValueOnce({ data: mockVersion, error: null });

      mockFrom.eq.mockResolvedValue({ data: null, error: null });

      (projectAccess.canEditProject as jest.Mock).mockResolvedValue(true);

      await controller.update(mockReq as Request, mockRes as Response);

      expect(mockSupabase.from).toHaveBeenCalledWith('document_versions');
      expect(mockFrom.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          document_id: mockDocId,
          version_number: 2,
          content: 'Updated content',
          created_by: mockUserId,
        })
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it('should return 404 when document not found', async () => {
      mockFrom.single.mockResolvedValue({ data: null, error: { code: 'PGRST116' } });

      await controller.update(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Not found',
        message: 'Document not found',
      });
    });
  });

  describe('Version management', () => {
    it('should create initial version on document creation', async () => {
      mockReq.params = { projectId: mockProjectId };
      mockReq.body = {
        title: 'New Doc',
        content: 'Version 1 content',
      };

      mockFrom.single
        .mockResolvedValueOnce({ data: { id: mockProjectId }, error: null })
        .mockResolvedValueOnce({ data: { id: 'doc-1', slug: 'new-doc' }, error: null })
        .mockResolvedValueOnce({ data: { version_number: 1 }, error: null });

      mockFrom.eq.mockResolvedValue({ data: [], error: null });

      (projectAccess.canEditProject as jest.Mock).mockResolvedValue(true);

      await controller.create(mockReq as Request, mockRes as Response);

      expect(mockFrom.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          document_id: 'doc-1',
          version_number: 1,
          content: 'Version 1 content',
        })
      );
    });

    it('should increment version number on update', async () => {
      const mockDocId = 'doc-123';
      mockReq.params = { projectId: mockProjectId, documentId: mockDocId };
      mockReq.body = {
        content: 'Version 2 content',
      };

      const mockDocument = {
        id: mockDocId,
        project_id: mockProjectId,
        title: 'Existing Doc',
      };

      mockFrom.single
        .mockResolvedValueOnce({ data: mockDocument, error: null })
        .mockResolvedValueOnce({ data: { version_number: 1 }, error: null })
        .mockResolvedValueOnce({ data: { version_number: 2 }, error: null });

      mockFrom.eq.mockResolvedValue({ data: null, error: null });

      (projectAccess.canEditProject as jest.Mock).mockResolvedValue(true);

      await controller.update(mockReq as Request, mockRes as Response);

      expect(mockFrom.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          document_id: mockDocId,
          version_number: 2,
          content: 'Version 2 content',
        })
      );
    });
  });
});
