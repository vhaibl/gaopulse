import { Request, Response } from 'express';
import { CommentsController } from '../commentsController';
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

describe('CommentsController', () => {
  let controller: CommentsController;
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockSupabase: any;
  let mockFrom: any;

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new CommentsController();

    // Create mock Supabase chain
    mockFrom = {
      select: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn(),
    };

    mockSupabase = {
      from: jest.fn().mockReturnValue(mockFrom),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    mockReq = {
      user: { id: 'user-123', email: 'test@example.com' },
      supabase: mockSupabase,
      params: {},
      body: {},
    };
  });

  describe('createIssueComment', () => {
    const mockIssueId = 'issue-456';
    const mockProjectId = 'project-789';

    beforeEach(() => {
      mockReq.params = { id: mockIssueId };
      mockReq.body = { content: 'Test comment content' };
    });

    it('should create comment successfully', async () => {
      const mockIssue = {
        id: mockIssueId,
        repository: { id: 'repo-123', project_id: mockProjectId },
      };

      const mockComment = {
        id: 'comment-123',
        content: 'Test comment content',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        user: {
          id: 'user-123',
          username: 'testuser',
          email: 'test@example.com',
        },
      };

      mockFrom.single
        .mockResolvedValueOnce({ data: mockIssue, error: null })
        .mockResolvedValueOnce({ data: mockComment, error: null });

      (projectAccess.canAccessProject as jest.Mock).mockResolvedValue(true);

      await controller.createIssueComment(mockReq as Request, mockRes as Response);

      expect(mockSupabase.from).toHaveBeenCalledWith('issues');
      expect(mockSupabase.from).toHaveBeenCalledWith('issue_comments');
      expect(mockFrom.insert).toHaveBeenCalledWith({
        issue_id: mockIssueId,
        user_id: 'user-123',
        content: 'Test comment content',
      });
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        data: mockComment,
      });
    });

    it('should return 401 when user is not authenticated', async () => {
      mockReq.user = undefined;

      await controller.createIssueComment(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Unauthorized',
        message: 'User authentication required',
      });
    });

    it('should return 400 when content is missing', async () => {
      mockReq.body = {};

      await controller.createIssueComment(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Bad request',
        message: 'Issue ID and content are required',
      });
    });

    it('should return 404 when issue not found', async () => {
      mockFrom.single.mockResolvedValue({ data: null, error: { code: 'PGRST116' } });

      await controller.createIssueComment(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Not found',
        message: 'Issue not found',
      });
    });

    it('should return 403 when user lacks project access', async () => {
      const mockIssue = {
        id: mockIssueId,
        repository: { id: 'repo-123', project_id: mockProjectId },
      };

      mockFrom.single.mockResolvedValue({ data: mockIssue, error: null });
      (projectAccess.canAccessProject as jest.Mock).mockResolvedValue(false);

      await controller.createIssueComment(mockReq as Request, mockRes as Response);

      expect(projectAccess.canAccessProject).toHaveBeenCalledWith(
        mockSupabase,
        'user-123',
        mockProjectId
      );
      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Forbidden',
        message: 'You do not have permission to comment on this issue',
      });
    });

    it('should return 500 when comment creation fails', async () => {
      const mockIssue = {
        id: mockIssueId,
        repository: { id: 'repo-123', project_id: mockProjectId },
      };

      mockFrom.single
        .mockResolvedValueOnce({ data: mockIssue, error: null })
        .mockResolvedValueOnce({ data: null, error: new Error('Database error') });

      (projectAccess.canAccessProject as jest.Mock).mockResolvedValue(true);

      await controller.createIssueComment(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Internal server error',
        message: 'Failed to create comment',
      });
      expect(logger.error).toHaveBeenCalled();
    });

    it('should handle array ID in params', async () => {
      mockReq.params = { id: ['issue-456'] as any };
      mockReq.body = { content: 'Test comment' };

      const mockIssue = {
        id: 'issue-456',
        repository: { id: 'repo-123', project_id: mockProjectId },
      };

      mockFrom.single
        .mockResolvedValueOnce({ data: mockIssue, error: null })
        .mockResolvedValueOnce({
          data: { id: 'comment-123', content: 'Test comment' },
          error: null,
        });

      (projectAccess.canAccessProject as jest.Mock).mockResolvedValue(true);

      await controller.createIssueComment(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(201);
    });

    it('should handle text selection comments with offsets', async () => {
      mockReq.body = {
        content: 'Comment on selected text',
        start_offset: 10,
        end_offset: 25,
        selected_text: 'selected text',
      };

      const mockIssue = {
        id: mockIssueId,
        repository: { id: 'repo-123', project_id: mockProjectId },
      };

      const mockComment = {
        id: 'comment-123',
        content: 'Comment on selected text',
        start_offset: 10,
        end_offset: 25,
        selected_text: 'selected text',
        created_at: new Date().toISOString(),
        user: { id: 'user-123', username: 'testuser', email: 'test@example.com' },
      };

      mockFrom.single
        .mockResolvedValueOnce({ data: mockIssue, error: null })
        .mockResolvedValueOnce({ data: mockComment, error: null });

      (projectAccess.canAccessProject as jest.Mock).mockResolvedValue(true);

      await controller.createIssueComment(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({ data: mockComment });
    });
  });

  describe('Error handling', () => {
    it('should handle unexpected errors gracefully', async () => {
      mockReq.params = { id: 'issue-456' };
      mockReq.body = { content: 'Test' };

      mockSupabase.from.mockImplementation(() => {
        throw new Error('Unexpected error');
      });

      await controller.createIssueComment(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Internal server error',
        message: expect.stringContaining('unexpected error'),
      });
      expect(logger.error).toHaveBeenCalledWith('Create issue comment error:', expect.any(Error));
    });
  });
});
